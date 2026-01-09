import AsyncStorage from '@react-native-async-storage/async-storage';

const NOTES_KEY = 'user_notes';

export interface Note {
    id: string;
    contentId: string; // ID of the video/pdf/course
    text: string;
    timestamp: number; // Video timestamp or generic date
    createdAt: number;
}

class NoteService {
    private notes: Note[] = [];

    async init() {
        const data = await AsyncStorage.getItem(NOTES_KEY);
        if (data) {
            this.notes = JSON.parse(data);
        }
    }

    async addNote(contentId: string, text: string, timestamp: number = 0) {
        const newNote: Note = {
            id: Math.random().toString(36).substr(2, 9),
            contentId,
            text,
            timestamp,
            createdAt: Date.now()
        };
        this.notes.push(newNote);
        await this.save();
        console.log('[Notes] Added note for', contentId);
        return newNote;
    }

    getNotes(contentId: string) {
        return this.notes.filter(n => n.contentId === contentId).sort((a, b) => a.timestamp - b.timestamp);
    }

    async deleteNote(id: string) {
        this.notes = this.notes.filter(n => n.id !== id);
        await this.save();
    }

    private async save() {
        await AsyncStorage.setItem(NOTES_KEY, JSON.stringify(this.notes));
    }
}

export const noteService = new NoteService();
