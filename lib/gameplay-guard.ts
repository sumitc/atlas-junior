/** Shared signal so native/web back handlers know when a game is in progress. */
let gameplayActive = false;
const activeListeners = new Set<() => void>();
const leaveListeners = new Set<() => void>();

export function setGameplayActive(active: boolean): void {
  if (gameplayActive === active) {
    return;
  }
  gameplayActive = active;
  activeListeners.forEach((listener) => listener());
}

export function isGameplayActive(): boolean {
  return gameplayActive;
}

export function subscribeGameplayActive(listener: () => void): () => void {
  activeListeners.add(listener);
  return () => {
    activeListeners.delete(listener);
  };
}

/** Ask the active game screen to confirm leaving gameplay. */
export function requestLeaveGameplay(): void {
  leaveListeners.forEach((listener) => listener());
}

export function subscribeLeaveGameplay(listener: () => void): () => void {
  leaveListeners.add(listener);
  return () => {
    leaveListeners.delete(listener);
  };
}
