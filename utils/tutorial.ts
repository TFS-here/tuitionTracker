import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppRole } from '../context/RoleContext';

const TUTORIAL_VERSION = 1;

function tutorialKey(role: AppRole, uid?: string | null) {
  return `tutorial_${role}_completed_v${TUTORIAL_VERSION}_${uid ?? 'local'}`;
}

export async function hasCompletedTutorial(role: AppRole, uid?: string | null) {
  return (await AsyncStorage.getItem(tutorialKey(role, uid))) === 'true';
}

export async function completeTutorial(role: AppRole, uid?: string | null) {
  await AsyncStorage.setItem(tutorialKey(role, uid), 'true');
}
