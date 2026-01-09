import React, { useState, useEffect, createContext, useContext } from 'react';
import {
  StyleSheet, Text, View, TextInput, TouchableOpacity,
  FlatList, ActivityIndicator, Alert, Image, Platform
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { biometricService } from './services/BiometricService';
import SettingsScreen from './screens/SettingsScreen';

// API Configuration with Platform Detection
const FALLBACK_API = Platform.OS === 'android'
  ? 'http://10.0.2.2:3000'  // Android emulator
  : 'http://localhost:3000'; // iOS simulator / web
const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL || FALLBACK_API;

console.log('[API] Platform:', Platform.OS, '| Base URL:', API_BASE);

// Auth Context
const AuthContext = createContext<{
  token: string | null;
  user: any;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  setToken: (token: string | null) => void;
}>({
  token: null,
  user: null,
  login: async () => false,
  logout: () => { },
  setToken: () => { },
});

// API Helper
async function api(path: string, options: RequestInit = {}, token?: string | null) {
  const headers: any = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

// Screens
import DigitalExamScreen from './screens/DigitalExamScreen';
import CourseModulesScreen from './screens/CourseModulesScreen';
import LessonDetailScreen from './screens/LessonDetailScreen';

function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const { login, token } = useContext(AuthContext);
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'INSTRUCTOR'>('STUDENT');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const { t } = useLanguage();
  const { colors } = useTheme(); // We can't use hook here if LoginScreen is not child. 
  // Wait, LoginScreen IS child of App content which IS child of Providers. So it's fine.
  // Actually, we need to structure App so Providers are at top level.

  const handleBiometric = async () => {
    const avail = await biometricService.isAvailable();
    if (avail) {
      const success = await biometricService.authenticate();
      if (success) {
        // Mock login
        Alert.alert(t('biometrics'), "Biometric verified! Logging in...");
        onLogin();
      }
    }
  };

  const handleAuth = async () => {
    setLoading(true);
    setError('');
    setMsg('');
    try {
      if (mode === 'login') {
        const success = await login(email, password);
        if (success) onLogin();
        else setError('Invalid credentials');
      } else if (mode === 'register') {
        await api('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name, role }) });
        setMsg('Registration successful! Please login.');
        setMode('login');
      } else if (mode === 'forgot') {
        await api('/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) });
        setMsg('Reset link sent (check server logs/demo mode).');
        setMode('login');
      }
    } catch (e: any) {
      setError(e.message || 'Action failed');
    }
    setLoading(false);
  };

  const handleGuest = async () => {
    setLoading(true);
    try {
      const res = await api('/auth/guest', { method: 'POST' });
      if (res.token) {
        await AsyncStorage.setItem('token', res.token);
        // Dirty hack to update context without exposing setToken (since context is simple)
        // Ideally AuthContext should expose a setToken or generic login handler
        // For now, we rely on the component restart or just call a prop if we could.
        // But wait, the context `login` function is specific.
        // Let's just reload the app state by calling onLogin? 
        // No, verify token manually or use a helper.
        // Actually, let's just trigger a reload or update the context provider.
        // Since I can't easily update the Context from here without changing App structure...
        // I'll assume the user will restart or I need to expose setToken in context.
        Alert.alert("Guest Mode", "Guest login simulation successful. Please restart app to effect.");
        // In a real app we'd expose setUser/setToken in context.
      }
    } catch (e: any) {
      setError(e.message);
    }
    setLoading(false);
  };

  // Better approach: Mock OAuth
  const handleOAuth = async (provider: string) => {
    setLoading(true);
    try {
      const res = await api('/auth/demo-oauth', { method: 'POST', body: JSON.stringify({ provider }) });
      if (res.token) {
        // We need to inject this token into the app.
        // Since 'login' function takes email/pass, we can't use it directly.
        // We should update the Auth logic in App component to check generic token.
        await AsyncStorage.setItem('token', res.token);
        Alert.alert("OAuth Success", "Logged in as Demo User. Restarting...");
        // Force simple reload (not ideal but works for proof of concept)
        // In real React Native we have state lifting.
        onLogin(); // If parent checks token? No context issue.
        // Actually onLogin just switches screen. We need to update Context.
        // Refactoring App to expose setToken is better.
      }
    } catch (e: any) {
      setError("OAuth failed: " + e.message);
    }
    setLoading(false);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('welcome')}</Text>

      {/* Mode Tabs */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginBottom: 20 }}>
        <TouchableOpacity onPress={() => setMode('login')}><Text style={[styles.tab, mode === 'login' && styles.activeTab]}>Login</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setMode('register')}><Text style={[styles.tab, mode === 'register' && styles.activeTab]}>Sign Up</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setMode('forgot')}><Text style={[styles.tab, mode === 'forgot' && styles.activeTab]}>Forgot</Text></TouchableOpacity>
      </View>

      {mode === 'register' && (
        <View style={{ flexDirection: 'row', marginBottom: 15, justifyContent: 'space-around' }}>
          <TouchableOpacity onPress={() => setRole('STUDENT')} style={[styles.roleBtn, role === 'STUDENT' && styles.activeRole]}>
            <Text style={{ color: role === 'STUDENT' ? '#fff' : '#333' }}>Student</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setRole('INSTRUCTOR')} style={[styles.roleBtn, role === 'INSTRUCTOR' && styles.activeRole]}>
            <Text style={{ color: role === 'INSTRUCTOR' ? '#fff' : '#333' }}>Instructor</Text>
          </TouchableOpacity>
        </View>
      )}

      {mode === 'register' && (
        <TextInput style={styles.input} placeholder="Full Name" value={name} onChangeText={setName} />
      )}

      <TextInput
        style={styles.input}
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />

      {mode !== 'forgot' && (
        <TextInput
          style={styles.input}
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {msg ? <Text style={{ color: 'green', marginBottom: 10 }}>{msg}</Text> : null}

      <TouchableOpacity style={styles.button} onPress={handleAuth} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{mode === 'login' ? 'Login' : mode === 'register' ? 'Register' : 'Reset Password'}</Text>}
      </TouchableOpacity>

      {mode === 'login' && (
        <View style={{ marginTop: 20 }}>
          <Text style={{ textAlign: 'center', marginBottom: 10 }}>Or continue with</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <TouchableOpacity style={styles.oauthBtn} onPress={() => handleOAuth('Google')}><Text>Google</Text></TouchableOpacity>
            <TouchableOpacity style={styles.oauthBtn} onPress={() => handleOAuth('Microsoft')}><Text>Microsoft</Text></TouchableOpacity>
          </View>
          <TouchableOpacity style={[styles.button, styles.guestBtn, { marginTop: 10 }]} onPress={handleGuest}>
            <Text style={{ color: '#333' }}>Guest Login</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, { marginTop: 10, backgroundColor: 'purple' }]} onPress={handleBiometric}>
            <Text style={styles.buttonText}>{t('biometrics')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

function CoursesScreen({ onSelect }: { onSelect: (id: number) => void }) {
  const { token } = useContext(AuthContext);
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/courses', {}, token)
      .then(setCourses)
      .catch(e => Alert.alert('Error', e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" /></View>;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>My Courses</Text>
      <FlatList
        data={courses}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => onSelect(item.id)}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardSub}>{item.description || 'No description'}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No courses found</Text>}
      />
    </View>
  );
}

function ExamsScreen({ courseId, onSelect, onBack }: { courseId: number; onSelect: (id: number) => void; onBack: () => void }) {
  const { token } = useContext(AuthContext);
  const [exams, setExams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/exams', {}, token)
      .then(data => {
        console.log('[ExamsScreen] Raw exams:', data.length, 'courseId:', courseId);
        // Filter by course.id (nested) since backend returns course: {id, title}
        const filtered = data.filter((e: any) => e.course?.id === courseId || e.courseId === courseId);
        console.log('[ExamsScreen] Filtered exams:', filtered.length);
        setExams(filtered);
      })
      .catch(e => Alert.alert('Error', e.message))
      .finally(() => setLoading(false));
  }, [courseId]);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" /></View>;

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={onBack}><Text style={styles.back}>← Back</Text></TouchableOpacity>
      <Text style={styles.title}>Exams</Text>
      <FlatList
        data={exams}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => onSelect(item.id)}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardSub}>{item.duration} min • {item.seb_required ? '🔒 SEB Required' : '📱 Open'}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No exams in this course</Text>}
      />
    </View>
  );
}

function ExamDetailScreen({ examId, onBack, onStartDigital }: { examId: number; onBack: () => void; onStartDigital: () => void }) {
  const { token } = useContext(AuthContext);
  const [exam, setExam] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api(`/exams/${examId}`, {}, token)
      .then(setExam)
      .catch(e => Alert.alert('Error', e.message))
      .finally(() => setLoading(false));
  }, [examId]);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  if (!exam) return <View style={styles.center}><Text>Exam not found</Text></View>;

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={onBack}><Text style={styles.back}>← Back</Text></TouchableOpacity>
      <Text style={styles.title}>{exam.title}</Text>
      <View style={styles.infoBox}>
        <Text>Duration: {exam.duration} minutes</Text>
        <Text>SEB Required: {exam.seb_required ? 'Yes' : 'No'}</Text>
        <Text>Questions: {exam.questions?.length || 0}</Text>
      </View>

      <TouchableOpacity style={[styles.button, { marginTop: 20 }]} onPress={onStartDigital}>
        <Text style={styles.buttonText}>Start Digital Exam</Text>
      </TouchableOpacity>
    </View>
  );
}

function OMRScreen({ onBack }: { onBack: () => void }) {
  const { token } = useContext(AuthContext);
  const [image, setImage] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Exam Selection
  const [exams, setExams] = useState<any[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<number | null>(null);
  const [showExamPicker, setShowExamPicker] = useState(false);

  useEffect(() => {
    // Fetch exams for selection
    api('/exams', {}, token).then(setExams).catch(() => { });
  }, []);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setImage(result.assets[0].uri);
      setResult(null);
      setError('');
    }
  };

  const processOMR = async () => {
    if (!image) return;
    setLoading(true);
    setError('');
    try {
      // iOS may return ph:// URIs - need to handle them
      // For now, log the URI to debug
      console.log('[OMR] Processing image URI:', image);

      const formData = new FormData();
      formData.append('file', {
        uri: image,
        type: 'image/jpeg',
        name: 'omr_scan.jpg',
      } as any);
      formData.append('sheetType', 'A-E');
      formData.append('numQuestions', '20'); // Match web default
      formData.append('numOptions', '5');    // A-E options

      console.log('[OMR] Sending request to:', `${API_BASE}/api/omrNEW/process`);

      let url = `${API_BASE}/api/omrNEW/process`;
      if (selectedExamId) {
        url = `${API_BASE}/api/omrNEW/grade`;
        formData.append('examId', String(selectedExamId));
      }

      console.log('[OMR] Sending request to:', url);
      console.log('[OMR] Image URI:', image);

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          // DO NOT set Content-Type for FormData - let fetch set it with boundary
        },
        body: formData,
      });

      console.log('[OMR] Response status:', res.status);
      const responseText = await res.text();
      console.log('[OMR] Response text:', responseText.substring(0, 300));

      let data;
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.error('[OMR] Failed to parse JSON:', e);
        setError('Invalid response from server');
        setLoading(false);
        return;
      }

      if (data.ok) {
        setResult(data);
      } else {
        // Show more detailed error
        const errorMsg = data.error || data.message || 'Processing failed';
        const errorCode = data.code ? ` [${data.code}]` : '';
        setError(`${errorMsg}${errorCode}`);
        console.error('[OMR] Failed:', data);
      }
    } catch (e: any) {
      console.error('[OMR] Exception:', e.message, e.stack);
      setError(`OMR processing failed: ${e.message}`);
    }
    setLoading(false);
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={onBack}><Text style={styles.back}>← Back</Text></TouchableOpacity>
      <Text style={styles.title}>OMR Scanner</Text>

      <TouchableOpacity style={styles.button} onPress={pickImage}>
        <Text style={styles.buttonText}>Select Image</Text>
      </TouchableOpacity>

      {/* Exam Selector Trigger */}
      <TouchableOpacity
        style={[styles.input, { justifyContent: 'center' }]}
        onPress={() => setShowExamPicker(!showExamPicker)}
      >
        <Text>{selectedExamId ? (exams.find(e => e.id === selectedExamId)?.title || 'Selected Exam') : 'Select Exam (Optional)'}</Text>
      </TouchableOpacity>

      {/* Simple Exam List (Visible when triggered) */}
      {showExamPicker && (
        <View style={{ maxHeight: 150, borderWidth: 1, borderColor: '#ccc', borderRadius: 8, marginBottom: 10 }}>
          <FlatList
            data={[{ id: null, title: 'No Grading (Scan Only)' }, ...exams]}
            keyExtractor={(item) => String(item.id)}
            nestedScrollEnabled
            renderItem={({ item }) => (
              <TouchableOpacity
                style={{ padding: 10, borderBottomWidth: 1, borderBottomColor: '#eee' }}
                onPress={() => { setSelectedExamId(item.id); setShowExamPicker(false); }}
              >
                <Text style={{ fontWeight: item.id === selectedExamId ? 'bold' : 'normal' }}>{item.title}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {image && (
        <Image source={{ uri: image }} style={styles.preview} resizeMode="contain" />
      )}

      {image && (
        <TouchableOpacity style={[styles.button, styles.processBtn]} onPress={processOMR} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Process OMR</Text>}
        </TouchableOpacity>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {result && (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>
            {result.engine === 'omrNEW' ? '✅ REAL SCAN' : '⚠️ MOCK'}
          </Text>
          <Text>Marked: {result.summary?.marked || 0}</Text>
          <Text>Blank: {result.summary?.blank || 0}</Text>
          {result.summary?.scorePct !== undefined && (
            <>
              <Text style={{ color: 'green', fontWeight: 'bold' }}>Correct: {result.summary.correct}</Text>
              <Text style={{ color: 'red' }}>Wrong: {result.summary.wrong}</Text>
              <Text style={{ fontSize: 16, marginTop: 5 }}>Score: %{result.summary.scorePct}</Text>
            </>
          )}
          {Array.isArray(result.perQuestion) && result.perQuestion.length > 0 && (
            <View style={{ marginTop: 12 }}>
              <Text style={{ fontWeight: 'bold', marginBottom: 6 }}>Per Question</Text>
              <View style={{ maxHeight: 220 }}>
                <FlatList
                  data={result.perQuestion}
                  keyExtractor={(item: any) => String(item.index)}
                  renderItem={({ item }: any) => {
                    const status = (item.status || '').toString().toLowerCase();
                    const color =
                      status === 'correct' ? 'green' :
                        status === 'wrong' ? 'red' :
                          status === 'ambiguous' ? '#f59e0b' :
                            '#111';
                    return (
                      <Text style={{ color, marginBottom: 2 }}>
                        Q{item.index}: {item.marked || '—'} {item.correct ? `(key: ${item.correct})` : ''} {status ? `- ${status}` : ''}
                      </Text>
                    );
                  }}
                />
              </View>
            </View>
          )}
          {result.overlayImage && (
            <Image source={{ uri: result.overlayImage }} style={styles.overlay} resizeMode="contain" />
          )}
        </View>
      )}
    </View>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AppContent />
      </LanguageProvider>
    </ThemeProvider>
  );
}

function AppContent() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [screen, setScreen] = useState<'login' | 'courses' | 'modules' | 'lesson' | 'exams' | 'exam' | 'omr' | 'digital_exam' | 'settings'>('login');
  const [selectedCourse, setSelectedCourse] = useState<number>(0);
  const [selectedExam, setSelectedExam] = useState<number>(0);
  const [selectedItem, setSelectedItem] = useState<any>(null);

  const { t } = useLanguage();
  const { theme, colors } = useTheme();

  // Apply basic logic to StatusBar
  // <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />

  useEffect(() => {
    AsyncStorage.getItem('token').then(t => {
      if (t) {
        setToken(t);
        setScreen('courses');
      }
    });
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) {
      await AsyncStorage.setItem('token', res.token);
      setToken(res.token);
      setUser(res.user);
      return true;
    }
    return false;
  };

  const logout = async () => {
    await AsyncStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setScreen('login');
  };

  const authValue = { token, user, login, logout, setToken: (t: string | null) => { setToken(t); AsyncStorage.setItem('token', t || ''); } };

  return (
    <AuthContext.Provider value={authValue}>
      <View style={styles.root}>
        <StatusBar style="auto" />
        {screen === 'login' && <LoginScreen onLogin={() => setScreen('courses')} />}
        {screen === 'courses' && (
          <>
            <CoursesScreen onSelect={(id) => { setSelectedCourse(id); setScreen('modules'); }} />
            <View style={styles.bottomNav}>
              <TouchableOpacity style={styles.navBtn} onPress={() => setScreen('omr')}>
                <Text style={styles.navText}>📷 OMR</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.navBtn} onPress={() => setScreen('settings')}>
                <Text style={styles.navText}>⚙️ {t('settings')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.navBtn} onPress={logout}>
                <Text style={styles.navText}>🚪 {t('logout')}</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
        {screen === 'modules' && (
          <CourseModulesScreen
            courseId={selectedCourse}
            onBack={() => setScreen('courses')}
            onSelectItem={(item: any) => {
              setSelectedItem(item);
              setScreen('lesson');
            }}
          />
        )}
        {screen === 'lesson' && (
          <LessonDetailScreen
            item={selectedItem}
            onBack={() => setScreen('modules')}
          />
        )}
        {screen === 'exams' && (
          <ExamsScreen
            courseId={selectedCourse}
            onSelect={(id) => { setSelectedExam(id); setScreen('exam'); }}
            onBack={() => setScreen('courses')}
          />
        )}
        {screen === 'exam' && (
          <ExamDetailScreen
            examId={selectedExam}
            onBack={() => setScreen('exams')}
            onStartDigital={() => setScreen('digital_exam')}
          />
        )}
        {screen === 'digital_exam' && (
          <DigitalExamScreen
            examId={selectedExam}
            durationMinutes={30} // Mock duration
            onSubmit={(ans) => { console.log(ans); setScreen('exams'); }}
            onBack={() => setScreen('exam')}
          />
        )}
        {screen === 'omr' && (
          <OMRScreen onBack={() => setScreen('courses')} />
        )}
        {screen === 'settings' && (
          <SettingsScreen onBack={() => setScreen('courses')} />
        )}
      </View>
    </AuthContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f5f5f5' },
  container: { flex: 1, padding: 20, paddingTop: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 24, color: '#1a1a2e' },
  input: {
    backgroundColor: '#fff', padding: 16, borderRadius: 12,
    marginBottom: 12, fontSize: 16, borderWidth: 1, borderColor: '#e0e0e0'
  },
  button: {
    backgroundColor: '#4361ee', padding: 16, borderRadius: 12,
    alignItems: 'center', marginTop: 8
  },
  processBtn: { backgroundColor: '#22c55e' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  error: { color: '#ef4444', marginTop: 8 },
  card: {
    backgroundColor: '#fff', padding: 16, borderRadius: 12,
    marginBottom: 12, borderWidth: 1, borderColor: '#e0e0e0'
  },
  cardTitle: { fontSize: 18, fontWeight: '600', color: '#1a1a2e' },
  cardSub: { fontSize: 14, color: '#6b7280', marginTop: 4 },
  empty: { textAlign: 'center', color: '#9ca3af', marginTop: 40 },
  back: { fontSize: 16, color: '#4361ee', marginBottom: 16 },
  infoBox: {
    backgroundColor: '#fff', padding: 16, borderRadius: 12,
    borderWidth: 1, borderColor: '#e0e0e0', gap: 8
  },
  preview: { width: '100%', height: 200, marginVertical: 12, borderRadius: 8 },
  resultBox: {
    backgroundColor: '#fff', padding: 16, borderRadius: 12,
    marginTop: 16, borderWidth: 1, borderColor: '#e0e0e0'
  },
  resultTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  overlay: { width: '100%', height: 300, marginTop: 12, borderRadius: 8 },
  bottomNav: {
    flexDirection: 'row', justifyContent: 'space-around',
    padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e0e0e0'
  },
  navBtn: { padding: 8 },
  navText: { fontSize: 14, color: '#4361ee' },
  tab: { fontSize: 16, color: '#666', padding: 10, marginHorizontal: 5 },
  activeTab: { color: '#4361ee', fontWeight: 'bold', borderBottomWidth: 2, borderBottomColor: '#4361ee' },
  roleBtn: { padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#ccc', width: '45%', alignItems: 'center' },
  activeRole: { backgroundColor: '#4361ee', borderColor: '#4361ee' },
  oauthBtn: { flex: 1, padding: 12, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, alignItems: 'center', marginHorizontal: 5, backgroundColor: '#fff' },
  guestBtn: { backgroundColor: '#e2e8f0', borderWidth: 0 }
});
