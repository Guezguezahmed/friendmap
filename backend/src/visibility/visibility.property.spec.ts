import * as fc from 'fast-check';
import { SharingMode } from '@prisma/client';
import { VisibilityService, LocationSettingState } from './visibility.service';

describe('VisibilityService Property-Based Authorization Fuzzing (fast-check)', () => {
  let service: VisibilityService;

    // PrismaService and RedisService are not needed for pure invariant evaluations
    service = new VisibilityService(
      null as unknown as import('../prisma/prisma.service').PrismaService,
      null as unknown as import('../redis/redis.service').RedisService,
    );

  // Generator for valid User IDs
  const userIdArb = fc.uuid();

  // Generator for SharingModes
  const sharingModeArb = fc.constantFrom(
    SharingMode.EVERYONE,
    SharingMode.SELECTED,
    SharingMode.EXCEPT,
    SharingMode.GHOST,
  );

  // Generator for Friendship Statuses
  const friendshipStatusArb = fc.constantFrom('NONE', 'PENDING', 'ACCEPTED', 'REJECTED');

  // Arbitrary generator for random visibility state combinations
  const visibilityScenarioArb = fc
    .record({
      ownerId: userIdArb,
      viewerId: userIdArb,
      mode: sharingModeArb,
      friendshipStatus: friendshipStatusArb,
      randomUuids: fc.array(userIdArb, { minLength: 0, maxLength: 20 }),
      viewerInAllowList: fc.boolean(),
      viewerInBlockList: fc.boolean(),
    })
    .map((scenario) => {
      // Assemble allowList and blockList
      const allowList = [...scenario.randomUuids];
      const blockList = [...scenario.randomUuids.slice(0, 10)];

      if (scenario.viewerInAllowList && !allowList.includes(scenario.viewerId)) {
        allowList.push(scenario.viewerId);
      }
      if (!scenario.viewerInAllowList) {
        const idx = allowList.indexOf(scenario.viewerId);
        if (idx !== -1) allowList.splice(idx, 1);
      }

      if (scenario.viewerInBlockList && !blockList.includes(scenario.viewerId)) {
        blockList.push(scenario.viewerId);
      }
      if (!scenario.viewerInBlockList) {
        const idx = blockList.indexOf(scenario.viewerId);
        if (idx !== -1) blockList.splice(idx, 1);
      }

      const setting: LocationSettingState = {
        mode: scenario.mode,
        allowList,
        blockList,
      };

      return {
        ownerId: scenario.ownerId,
        viewerId: scenario.viewerId,
        setting,
        friendshipStatus: scenario.friendshipStatus,
        isAcceptedFriend: scenario.friendshipStatus === 'ACCEPTED',
        viewerInAllowList: scenario.viewerInAllowList,
        viewerInBlockList: scenario.viewerInBlockList,
      };
    });

  it('PROPERTY INVARIANT 1: Ghost Mode Invariant (Zero Leakage under 1,000 fuzz combinations)', () => {
    fc.assert(
      fc.property(visibilityScenarioArb, (scenario) => {
        // Force GHOST mode
        const ghostSetting: LocationSettingState = {
          ...scenario.setting,
          mode: SharingMode.GHOST,
        };

        if (scenario.ownerId !== scenario.viewerId) {
          const canSee = service.evaluateVisibility(
            scenario.ownerId,
            scenario.viewerId,
            ghostSetting,
            scenario.isAcceptedFriend,
          );

          // Under GHOST mode, no non-self viewer can EVER see the owner's location
          expect(canSee).toBe(false);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('PROPERTY INVARIANT 2: Friendship Precondition Invariant (Zero Non-Friend Leakage)', () => {
    fc.assert(
      fc.property(visibilityScenarioArb, (scenario) => {
        // If friendship is NOT accepted, visibility MUST be false regardless of mode or lists
        if (!scenario.isAcceptedFriend && scenario.ownerId !== scenario.viewerId) {
          const canSee = service.evaluateVisibility(
            scenario.ownerId,
            scenario.viewerId,
            scenario.setting,
            scenario.isAcceptedFriend,
          );

          expect(canSee).toBe(false);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('PROPERTY INVARIANT 3: SELECTED (Allow-List) Strict Invariant', () => {
    fc.assert(
      fc.property(visibilityScenarioArb, (scenario) => {
        const selectedSetting: LocationSettingState = {
          ...scenario.setting,
          mode: SharingMode.SELECTED,
        };

        if (scenario.ownerId !== scenario.viewerId) {
          const canSee = service.evaluateVisibility(
            scenario.ownerId,
            scenario.viewerId,
            selectedSetting,
            scenario.isAcceptedFriend,
          );

          // Can see IFF friend is accepted AND explicitly in allowList
          const expected = scenario.isAcceptedFriend && scenario.viewerInAllowList;
          expect(canSee).toBe(expected);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('PROPERTY INVARIANT 4: EXCEPT (Block-List) Strict Exclusion Invariant', () => {
    fc.assert(
      fc.property(visibilityScenarioArb, (scenario) => {
        const exceptSetting: LocationSettingState = {
          ...scenario.setting,
          mode: SharingMode.EXCEPT,
        };

        if (scenario.ownerId !== scenario.viewerId) {
          const canSee = service.evaluateVisibility(
            scenario.ownerId,
            scenario.viewerId,
            exceptSetting,
            scenario.isAcceptedFriend,
          );

          // Can see IFF friend is accepted AND NOT in blockList
          const expected = scenario.isAcceptedFriend && !scenario.viewerInBlockList;
          expect(canSee).toBe(expected);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('PROPERTY INVARIANT 5: Filter Consistency Invariant (Set-Level vs Point-Level Equivalence)', () => {
    fc.assert(
      fc.property(
        userIdArb,
        fc.array(userIdArb, { minLength: 1, maxLength: 50 }),
        sharingModeArb,
        fc.array(userIdArb),
        fc.array(userIdArb),
        (ownerId, friendIds, mode, allowList, blockList) => {
          const setting: LocationSettingState = { mode, allowList, blockList };

          // 1. Bulk filter calculation
          const authorizedSubset = service.filterAuthorizedViewers(friendIds, setting);
          const authorizedSet = new Set(authorizedSubset);

          // 2. Element-by-element point evaluation
          for (const friendId of friendIds) {
            const pointCanSee = service.evaluateVisibility(ownerId, friendId, setting, true);
            expect(authorizedSet.has(friendId)).toBe(pointCanSee);
          }
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('PROPERTY INVARIANT 6: Self-Visibility Identity Invariant', () => {
    fc.assert(
      fc.property(userIdArb, visibilityScenarioArb, (userId, scenario) => {
        // A user must ALWAYS be able to see their own location
        const canSeeSelf = service.evaluateVisibility(
          userId,
          userId,
          scenario.setting,
          scenario.isAcceptedFriend,
        );

        expect(canSeeSelf).toBe(true);
      }),
      { numRuns: 1000 },
    );
  });
});
