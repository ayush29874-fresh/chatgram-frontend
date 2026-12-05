export interface User { _id: string; username: string; email?: string; avatarUrl?: string; lastSeen?: string }
export interface Reaction { user: string; emoji: string }
export type MessageType = 'text' | 'image' | 'audio';
export interface Message {
  _id: string; conversation: string; sender: string; type: MessageType;
  text?: string; mediaUrl?: string; duration?: number; waveform?: number[];
  status: 'sent' | 'delivered' | 'read'; createdAt: string; readAt?: string;
    reactions?: Reaction[];
}
export interface Conversation {
  _id: string; participants: User[]; lastMessage?: Message; lastMessageAt: string;
  unread?: Record<string, number>;
}
