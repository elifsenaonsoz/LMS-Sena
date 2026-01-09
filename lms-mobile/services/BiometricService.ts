import AsyncStorage from '@react-native-async-storage/async-storage';
// In real app: import * as LocalAuthentication from 'expo-local-authentication';

class BiometricService {
    async isAvailable(): Promise<boolean> {
        // Mock for demo
        return true;
    }

    async authenticate(): Promise<boolean> {
        // Mock auth
        console.log('[Biometric] Authenticating...');
        return new Promise(resolve => setTimeout(() => {
            console.log('[Biometric] Success');
            resolve(true);
        }, 1000));
    }
}

export const biometricService = new BiometricService();
