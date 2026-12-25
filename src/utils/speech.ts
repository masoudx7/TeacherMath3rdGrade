// Speech synthesis is currently disabled; export capability flag so UI hides unavailable audio buttons.

export const isSpeechSynthesisAvailable = (): boolean => false;

export const speakPersianText = (
  _text: string,
  _onStart?: () => void,
  _onEnd?: () => void,
  onError?: () => void
): boolean => {
  if (onError) onError();
  return false;
};

export const stopPersianSpeech = (): void => {
  // No-op
};
