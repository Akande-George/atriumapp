export const EASY_PIN_MESSAGE = "That PIN is easy to guess. Do not use the same digit 4 times or digits in a row, such as 1234.";

/** Four of the same digit, or four that count up or down. */
export function isEasyPin(pin: string): boolean {
  const steps = [...pin].slice(1).map((digit, index) => Number(digit) - Number(pin[index]));
  return [0, 1, -1].some((step) => steps.every((item) => item === step));
}
