import AsyncStorage from '@react-native-async-storage/async-storage';
import { resetStuckProcessingMutations } from './queueCore';
import { QueuedMutation } from './types';

const QUEUE_STORAGE_KEY = 'offline_mutation_queue_v1';

export async function loadMutationQueue(now = Date.now()): Promise<QueuedMutation[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return resetStuckProcessingMutations(parsed as QueuedMutation[], now);
  } catch (error) {
    console.warn('[queueStorage] failed to load queue; resetting', error);
    return [];
  }
}

export async function saveMutationQueue(queue: readonly QueuedMutation[]): Promise<void> {
  try {
    if (queue.length === 0) {
      await AsyncStorage.removeItem(QUEUE_STORAGE_KEY);
      return;
    }
    await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch (error) {
    console.warn('[queueStorage] failed to persist queue', error);
  }
}
