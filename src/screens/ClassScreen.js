import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Linking, Pressable, ScrollView, Text, View,
} from 'react-native';

import {
  Card, EmptyState, GreenHeader, Loading, RoundIcon, Screen, SourceNotice,
} from '../components/ui';
import { useAsync } from '../components/useAsync';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import * as Api from '../services/ApiService';
import { colors, radius, type } from '../theme';

/** Isi satu kelas Edvanta: daftar pelajaran, materi teksnya, dan tautan videonya. */
export default function ClassScreen({ route, navigation }) {
  const { ui } = useAuth();
  const course = route?.params?.course || {};

  const { loading, data } = useAsync(
    () => Api.getClassLessons(course.id, ui),
    [course.id, ui]
  );

  const open = async (url) => {
    try {
      await Linking.openURL(url);
    } catch {
      // Tautan rusak dari sisi mitra; tidak perlu menjatuhkan layar.
    }
  };

  const header = (
    <GreenHeader style={{ paddingBottom: 22 }}>
      <Pressable
        onPress={() => navigation.goBack()}
        accessibilityRole="button"
        hitSlop={12}
        style={{ marginBottom: 14 }}
      >
        <Ionicons name="arrow-back" size={24} color={colors.onGreen} />
      </Pressable>
      <Text style={type.headerTitle} numberOfLines={3}>{course.title}</Text>
      <Text style={type.headerSub}>{course.category || t(ui, 'umum')}</Text>
    </GreenHeader>
  );

  if (loading && !data) {
    return <Screen>{header}<Loading label={t(ui, 'memuatKelas')} /></Screen>;
  }

  const lessons = data?.items || [];
  // Edvanta menyebut kelas ini punya pelajaran, tapi tak satu pun terbaca oleh API key
  // kelompok kita: isinya bukan kosong, hanya belum dibuka untuk kita.
  const locked = lessons.length === 0 && (course.lesson_count || 0) > 0;

  return (
    <Screen>
      {header}
      <ScrollView contentContainerStyle={{ padding: 22, gap: 14 }}>
        {course.description ? (
          <Card>
            <Text style={type.body}>{course.description}</Text>
          </Card>
        ) : null}

        <Text style={type.section}>{t(ui, 'pelajaran')}</Text>

        <SourceNotice
          source={data?.source}
          retryLabel={t(ui, 'cobaLagi')}
          staleLabel={t(ui, 'belumTerbaru')}
          downLabel={t(ui, 'sumberMati')}
        />

        {data?.source?.available !== false && lessons.length === 0 ? (
          <View style={{ paddingVertical: 40 }}>
            <EmptyState
              icon={(
                <RoundIcon>
                  <Ionicons name="book-outline" size={38} color={colors.green600} />
                </RoundIcon>
              )}
              title={locked ? t(ui, 'isiTerkunci') : t(ui, 'belumAdaPelajaran')}
              message={locked
                ? t(ui, 'isiTerkunciPesan').replace('{n}', course.lesson_count)
                : t(ui, 'belumAdaPelajaranPesan')}
            />
          </View>
        ) : null}

        {lessons.map((lesson, i) => (
          <Card key={lesson.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                backgroundColor: colors.mint,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.green600 }}>
                  {lesson.order ?? i + 1}
                </Text>
              </View>
              <Text style={[type.section, { flex: 1 }]}>{lesson.title}</Text>
            </View>

            {lesson.content ? <Text style={type.body}>{lesson.content}</Text> : null}

            {lesson.video_url ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => open(lesson.video_url)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  alignSelf: 'flex-start',
                  backgroundColor: colors.mint,
                  borderRadius: radius.pill,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                }}
              >
                <Ionicons name="logo-youtube" size={16} color={colors.green600} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.green600 }}>
                  {t(ui, 'tontonVideo')}
                </Text>
              </Pressable>
            ) : null}

            {lesson.quiz ? (
              <View
                style={{
                  gap: 8,
                  backgroundColor: colors.bg,
                  borderRadius: 13,
                  borderLeftWidth: 3,
                  borderLeftColor: colors.gold,
                  padding: 12,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Ionicons name="help-circle-outline" size={16} color={colors.green600} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.green900 }}>
                    {lesson.quiz.title || t(ui, 'kuis')}
                  </Text>
                </View>

                <Text style={{ fontSize: 12, color: colors.muted }}>
                  {t(ui, 'jumlahSoal').replace('{n}', lesson.quiz.question_count)}
                  {lesson.quiz.passing_score != null
                    ? ` · ${t(ui, 'nilaiLulus').replace('{n}', lesson.quiz.passing_score)}`
                    : ''}
                </Text>

                {lesson.quiz.questions.map((q, qi) => (
                  <View key={qi} style={{ gap: 3 }}>
                    <Text style={{ fontSize: 13, color: colors.green900, fontWeight: '600' }}>
                      {qi + 1}. {q.question}
                    </Text>
                    {q.options.map((opt, oi) => (
                      <Text key={oi} style={{ fontSize: 12, color: colors.muted, marginLeft: 10 }}>
                        {String.fromCharCode(97 + oi)}. {opt}
                      </Text>
                    ))}
                  </View>
                ))}

                <Text style={{ fontSize: 11, color: colors.muted, fontStyle: 'italic' }}>
                  {t(ui, 'kuisCatatan')}
                </Text>
              </View>
            ) : null}
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
