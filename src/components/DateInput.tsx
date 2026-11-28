// src/components/DateInput.tsx
import React from 'react';
import { Platform, StyleSheet, TextInput } from 'react-native';

interface DateInputProps {
  value: string;
  onChange: (date: string) => void;
  placeholder?: string;
  compact?: boolean;
}

export const getTodayDate = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const isValidDateString = (dateStr: string): boolean => {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
};

export default function DateInput({
  value,
  onChange,
  placeholder = 'YYYY-MM-DD',
  compact = false,
}: DateInputProps) {
  if (Platform.OS === 'web') {
    return React.createElement('input', {
      type: 'date',
      value: value,
      onChange: (e: any) => onChange(e.target.value),
      style: compact
        ? {
            border: '1px solid #ccc',
            borderRadius: '6px',
            padding: '7px 10px',
            fontSize: '13px',
            backgroundColor: '#ffffff',
            color: '#002060',
            fontWeight: 'bold',
            fontFamily: 'inherit',
            height: '36px',
            boxSizing: 'border-box',
          }
        : {
            width: '100%',
            border: '1px solid #ccc',
            borderRadius: '8px',
            padding: '10px 15px',
            fontSize: '16px',
            backgroundColor: '#fafafa',
            color: '#333',
            fontFamily: 'inherit',
            boxSizing: 'border-box',
          },
    });
  }

  return (
    <TextInput
      style={compact ? styles.compactInput : styles.fullInput}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      maxLength={10}
    />
  );
}

const styles = StyleSheet.create({
  fullInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: '#fafafa',
  },
  compactInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    backgroundColor: '#ffffff',
    width: 120,
  },
});