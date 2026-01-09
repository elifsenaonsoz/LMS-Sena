import AsyncStorage from '@react-native-async-storage/async-storage';

const PROGRESS_KEY = 'user_progress';

class ProgressService {
    private progress: Record<string, number> = {};

    async init() {
        const data = await AsyncStorage.getItem(PROGRESS_KEY);
        if (data) {
            this.progress = JSON.parse(data);
        }
    }

    async saveProgress(contentId: string, position: number) {
        this.progress[contentId] = position;
        // In a real app, debounce this save logic
        await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(this.progress));
        // console.log(`[Progress] Saved ${contentId} at ${position}`);
    }

    getProgress(contentId: string) {
        return this.progress[contentId] || 0;
    }
}

export const progressService = new ProgressService();
