export const isFilled = (...values: unknown[]): boolean =>
  values.every((value) => typeof value === 'string' && value.trim() !== '');

// Same rule as the web password validator.
export const isStrongPassword = (value: string): boolean =>
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(value);
