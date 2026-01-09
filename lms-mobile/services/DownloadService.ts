import AsyncStorage from '@react-native-async-storage/async-storage';

// Mock File System for Demo (In real app, use expo-file-system)
const MOCK_FS_KEY = 'offline_content_map';

export interface DownloadedItem {
    id: string;
    type: 'video' | 'pdf';
    localUri: string; // File system path
    originalUrl: string;
    progress: number; // 0-100
    status: 'downloading' | 'completed' | 'failed';
}

class DownloadService {
    private downloads: Record<string, DownloadedItem> = {};

    async init() {
        const data = await AsyncStorage.getItem(MOCK_FS_KEY);
        if (data) {
            this.downloads = JSON.parse(data);
        }
    }

    async downloadContent(id: string, type: 'video' | 'pdf', url: string) {
        // Simulate download
        this.downloads[id] = {
            id,
            type,
            localUri: 'file:///mock/storage/' + id, // Mock path
            originalUrl: url,
            progress: 0,
            status: 'downloading'
        };
        await this.save();

        console.log(`[Download] Started ${id}`);

        // Simulate progress
        setTimeout(() => this.updateProgress(id, 50), 1000);
        setTimeout(() => this.updateProgress(id, 100), 2000);
    }

    private async updateProgress(id: string, progress: number) {
        if (this.downloads[id]) {
            this.downloads[id].progress = progress;
            if (progress === 100) this.downloads[id].status = 'completed';
            await this.save();
            console.log(`[Download] ${id} : ${progress}%`);
        }
    }

    async getDownloadedContent(id: string) {
        return this.downloads[id] || null;
    }

    async isOfflineMode(): Promise<boolean> {
        const val = await AsyncStorage.getItem('offline_mode');
        return val === 'true';
    }

    async setOfflineMode(enabled: boolean) {
        await AsyncStorage.setItem('offline_mode', String(enabled));
    }

    private async save() {
        await AsyncStorage.setItem(MOCK_FS_KEY, JSON.stringify(this.downloads));
    }
}

export const downloadService = new DownloadService();
