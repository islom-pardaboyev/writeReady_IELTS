import { createContext, useContext } from 'react';

// Kept apart from the provider so the sidebar can ask for the picker without
// loading the pictures (the build prerenders pages outside Vite).
export const AvatarPickerContext = createContext<() => void>(() => {});

/** Opens the "Choose your avatar" dialog from anywhere. */
export const useAvatarPicker = () => useContext(AvatarPickerContext);
