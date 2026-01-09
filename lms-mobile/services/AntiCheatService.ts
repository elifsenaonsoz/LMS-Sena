import { AppState, AppStateStatus } from 'react-native';

type ViolationCallback = (violationType: 'BACKGROUND' | 'SPLIT_SCREEN', timestamp: number) => void;

class AntiCheatService {
    private subscription: any;
    private violationCallback: ViolationCallback | null = null;
    private isMonitoring: boolean = false;

    startMonitoring(callback: ViolationCallback) {
        if (this.isMonitoring) return;

        this.violationCallback = callback;
        this.isMonitoring = true;

        this.subscription = AppState.addEventListener('change', this.handleAppStateChange);
        console.log('[AntiCheat] Monitoring Started');
    }

    stopMonitoring() {
        if (this.subscription) {
            this.subscription.remove();
        }
        this.isMonitoring = false;
        this.violationCallback = null;
        console.log('[AntiCheat] Monitoring Stopped');
    }

    private handleAppStateChange = (nextAppState: AppStateStatus) => {
        if (nextAppState === 'background' || nextAppState === 'inactive') {
            console.warn('[AntiCheat] Violation Detected: App Backgrounded');
            if (this.violationCallback) {
                this.violationCallback('BACKGROUND', Date.now());
            }
        }
    };
}

export const antiCheatService = new AntiCheatService();
