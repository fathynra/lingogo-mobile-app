import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator, Pressable, Text, TextInput, View,
} from 'react-native';

import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import * as Api from '../services/ApiService';
import {
  colors, radius, type,
} from '../theme';
import { Card } from './ui';

/**
 * Terjemahan AI di layar Frasa. Bahasa tujuan diambil dari kota yang sedang dibuka,
 * jadi pengguna cukup menulis kalimatnya tanpa memilih bahasa lagi.
 *
 * Yang memanggil Gemini adalah phrase-service, bukan komponen ini. Kalau fitur itu
 * belum diaktifkan di server, balasannya 503 dan pesannya ditampilkan apa adanya.
 */
export default function TranslateBar({ language, ui }) {
  const { token } = useAuth();
  const [sentence, setSentence] = useState('');
  const [state, setState] = useState({ busy: false, error: null, result: null });

  if (!language?.code || !token) return null;

  const submit = async () => {
    const text = sentence.trim();
    if (!text || state.busy) return;
    setState({ busy: true, error: null, result: null });
    try {
      const result = await Api.translateSentence(token, language.code, text, ui);
      setState({ busy: false, error: null, result });
    } catch (e) {
      setState({ busy: false, error: e.message, result: null });
    }
  };

  const { result } = state;

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="sparkles" size={16} color={colors.gold} />
        <Text style={[type.section, { flex: 1 }]}>{t(ui, 'terjemahJudul')}</Text>
        <Text style={type.small}>{language.name}</Text>
      </View>

      <TextInput
        value={sentence}
        onChangeText={(v) => { setSentence(v); setState((s) => ({ ...s, error: null })); }}
        placeholder={t(ui, 'terjemahHint')}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={200}
        onSubmitEditing={submit}
        style={{
          minHeight: 64,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radius.sm,
          padding: 12,
          fontSize: 15,
          color: colors.ink,
          textAlignVertical: 'top',
        }}
      />

      <Pressable
        accessibilityRole="button"
        onPress={submit}
        disabled={!sentence.trim() || state.busy}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          minHeight: 46,
          borderRadius: radius.sm,
          backgroundColor: colors.mint,
          opacity: !sentence.trim() || state.busy ? 0.55 : pressed ? 0.9 : 1,
        })}
      >
        {state.busy
          ? <ActivityIndicator color={colors.green600} />
          : <Ionicons name="language" size={16} color={colors.green600} />}
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.green600 }}>
          {state.busy ? t(ui, 'terjemahSedang') : t(ui, 'terjemahTombol')}
        </Text>
      </Pressable>

      {state.error ? (
        <Text style={{ color: colors.danger, fontSize: 13 }}>{state.error}</Text>
      ) : null}

      {result ? (
        <View style={{
          flexDirection: 'row',
          gap: 14,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: 14,
        }}
        >
          <View style={{ width: 4, borderRadius: radius.pill, backgroundColor: colors.gold }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={type.phrase}>{result.translation}</Text>
            {result.pronunciation ? <Text style={type.pron}>{result.pronunciation}</Text> : null}
            {result.back_translation ? (
              <Text style={[type.meaning, { marginTop: 4 }]}>
                {t(ui, 'terjemahArti')}: {result.back_translation}
              </Text>
            ) : null}
            {result.note ? (
              <Text style={[type.small, { marginTop: 6 }]}>
                {t(ui, 'terjemahCatatan')}: {result.note}
              </Text>
            ) : null}
            <Text style={[type.small, { marginTop: 8, fontSize: 11.5 }]}>
              {t(ui, 'terjemahPeringatan')}
            </Text>
          </View>
        </View>
      ) : null}
    </Card>
  );
}
