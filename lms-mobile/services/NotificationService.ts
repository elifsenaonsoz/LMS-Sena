// In real app: import * as Notifications from 'expo-notifications';

class NotificationService {
    async registerForPushNotifications() {
        console.log('[Notification] Requesting permissions...');
        // Mock permission grant
        return 'ExponentPushToken[mock-token-123]';
    }

    async sendLocalNotification(title: string, body: string) {
        console.log(`[Notification] LOCAL: ${title} - ${body}`);
        alert(`🔔 ${title}\n${body}`);
    }
}

export const notificationService = new NotificationService();
