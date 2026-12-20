let registrationCompleted = false;

export function markRegistrationCompleted(): void {
  registrationCompleted = true;
}

export function registrationWasCompleted(): boolean {
  return registrationCompleted;
}

export function clearRegistrationCompleted(): void {
  registrationCompleted = false;
}
