import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { MapPin, Eye, EyeOff, Lock, Mail, User } from 'lucide-react-native';

export const AuthScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { login, register, isLoading, error, clearError } = useAuth();

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleToggleMode = (mode: boolean) => {
    if (isLoading) return;
    setIsLogin(mode);
    clearError();
    setValidationError(null);
  };

  const handleSubmit = async () => {
    if (isLoading) return;
    setValidationError(null);

    if (isLogin) {
      if (!identifier.trim() || !password.trim()) {
        setValidationError('Please enter both your email/username and password.');
        return;
      }
      await login(identifier.trim(), password);
    } else {
      if (!email.trim() || !identifier.trim() || !password.trim()) {
        setValidationError('Please fill in all registration fields.');
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        setValidationError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setValidationError('Password must be at least 6 characters long.');
        return;
      }
      await register(email.trim(), identifier.trim(), password);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 30, paddingBottom: insets.bottom + 30 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Brand Header */}
        <View style={styles.brandBox}>
          <View style={styles.iconCircle}>
            <MapPin size={34} color="#6366f1" />
          </View>
          <Text style={styles.appName}>
            Friend<Text style={styles.gradientText}>Map</Text>
          </Text>
          <Text style={styles.tagline}>
            Live, Private Location Sharing for Real Friends
          </Text>
        </View>

        {/* Auth Mode Tabs */}
        <View style={styles.tabBox}>
          <TouchableOpacity
            style={[styles.tabBtn, isLogin && styles.tabBtnActive]}
            onPress={() => handleToggleMode(true)}
            disabled={isLoading}
          >
            <Text style={[styles.tabText, isLogin && styles.tabTextActive]}>Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, !isLogin && styles.tabBtnActive]}
            onPress={() => handleToggleMode(false)}
            disabled={isLoading}
          >
            <Text style={[styles.tabText, !isLogin && styles.tabTextActive]}>Create Account</Text>
          </TouchableOpacity>
        </View>

        {/* Main Form Card */}
        <View style={styles.card}>
          {(error || validationError) && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error || validationError}</Text>
            </View>
          )}

          {!isLogin && (
            <View style={styles.fieldBox}>
              <Text style={styles.fieldLabel}>Email Address</Text>
              <View style={styles.inputWrapper}>
                <Mail size={18} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="you@example.com"
                  placeholderTextColor="#64748b"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  editable={!isLoading}
                />
              </View>
            </View>
          )}

          <View style={styles.fieldBox}>
            <Text style={styles.fieldLabel}>{isLogin ? 'Email or Username' : 'Username'}</Text>
            <View style={styles.inputWrapper}>
              <User size={18} color="#94a3b8" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={isLogin ? 'Enter your email or username' : 'Choose a username'}
                placeholderTextColor="#64748b"
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="none"
                editable={!isLoading}
              />
            </View>
          </View>

          <View style={styles.fieldBox}>
            <Text style={styles.fieldLabel}>Password</Text>
            <View style={styles.inputWrapper}>
              <Lock size={18} color="#94a3b8" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { paddingRight: 40 }]}
                placeholder="••••••••"
                placeholderTextColor="#64748b"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                editable={!isLoading}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword(!showPassword)}
                disabled={isLoading}
              >
                {showPassword ? (
                  <EyeOff size={18} color="#94a3b8" />
                ) : (
                  <Eye size={18} color="#94a3b8" />
                )}
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleSubmit}
            disabled={isLoading}
            activeOpacity={0.8}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitBtnText}>
                {isLogin ? 'Sign In' : 'Create Account'}
              </Text>
            )}
          </TouchableOpacity>

          {isLogin && (
            <View style={styles.demoSection}>
              <Text style={styles.demoSectionTitle}>⚡ 1-Click Demo Logins</Text>
              <View style={styles.demoPillsRow}>
                {[
                  { name: 'Alice', email: 'alice@example.com', mode: 'SELECTED', color: '#818cf8' },
                  { name: 'Bob', email: 'bob@example.com', mode: 'EVERYONE', color: '#10b981' },
                  { name: 'Carol', email: 'carol@example.com', mode: 'EVERYONE', color: '#38bdf8' },
                  { name: 'Dave', email: 'dave@example.com', mode: 'GHOST', color: '#f59e0b' },
                  { name: 'Eve', email: 'eve@example.com', mode: 'PENDING', color: '#ec4899' },
                ].map((u) => (
                  <TouchableOpacity
                    key={u.email}
                    style={styles.demoPill}
                    disabled={isLoading}
                    onPress={() => {
                      setIdentifier(u.email);
                      setPassword('password123');
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.demoPillName}>{u.name}</Text>
                    <Text style={[styles.demoPillBadge, { color: u.color }]}>{u.mode}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    justifyContent: 'center',
  },
  brandBox: {
    alignItems: 'center',
    marginBottom: 28,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  appName: {
    color: '#ffffff',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  gradientText: {
    color: '#818cf8',
  },
  tagline: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 6,
    textAlign: 'center',
  },
  tabBox: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    padding: 4,
    marginBottom: 18,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  tabBtnActive: {
    backgroundColor: '#6366f1',
  },
  tabText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  errorText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: '600',
  },
  fieldBox: {
    marginBottom: 16,
  },
  fieldLabel: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    color: '#ffffff',
    fontSize: 14,
  },
  eyeBtn: {
    padding: 8,
  },
  submitBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  demoSection: {
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  demoSectionTitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
    textAlign: 'center',
  },
  demoPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  demoPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  demoPillName: {
    color: '#f1f5f9',
    fontSize: 12,
    fontWeight: '600',
  },
  demoPillBadge: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});
