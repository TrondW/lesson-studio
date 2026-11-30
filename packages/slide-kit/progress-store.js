/**
 * Lesson Studio · Versioned Student Progress & 100-Point Gradebook Store (progress-store.js)
 *
 * Parameterized via `createProgressStore(config)` using `domain.config.json`:
 *   - `storagePrefix` (default: `DEFAULT_DOMAIN_CONFIG.storagePrefix`, i.e. `'lesson.studio'`)
 *   - `pedagogy.gradeWeights` (default: `{ quiz: 40, homework: 20, activities: 40 }`)
 *
 * Lesson Scoring (100 points total by default):
 *   - Mastery Check Quiz: 40 pts (scored by correctness)
 *   - Homework:           20 pts (bespoke per-item correctness OR completion)
 *   - Core Activities:    40 pts (Lecture + Readings + Assigned Videos completion)
 *       * Lecture + Readings + Videos -> 50% Lecture / 25% Readings / 25% Videos
 *       * Lecture + Readings only     -> 62.5% Lecture / 37.5% Readings
 *       * Lecture + Videos only       -> 62.5% Lecture / 37.5% Videos
 *       * Lecture only                -> 100% Lecture
 *
 * Course Grading (100% total):
 *   - Course Lessons:     75% of course grade
 *   - Final Exam:         25% of course grade
 */

import { DEFAULT_DOMAIN_CONFIG, resolveStorageKey } from '../domain-adapter/load-config.js';

export const QUIZ_WEIGHT = DEFAULT_DOMAIN_CONFIG.pedagogy.gradeWeights.quiz;
export const HOMEWORK_WEIGHT = DEFAULT_DOMAIN_CONFIG.pedagogy.gradeWeights.homework;
export const ACTIVITIES_WEIGHT = DEFAULT_DOMAIN_CONFIG.pedagogy.gradeWeights.activities;
export const COURSE_LESSONS_WEIGHT = 0.75;
export const COURSE_EXAM_WEIGHT = 0.25;

/** Stable identifier for a reading entry. */
export function getReadingId(reading, index = 0) {
  if (reading?.id) return String(reading.id);
  const slug = String(reading?.title || reading?.url || index)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  return `read-${index + 1}-${slug || 'item'}`;
}

/** Stable identifier for an assigned video entry. */
export function getVideoId(video, index = 0) {
  if (video?.id) return String(video.id);
  if (video?.youtubeId) return `vid-${video.youtubeId}`;
  return `vid-${index + 1}`;
}

/** Stable identifier for a homework task entry. */
export function getHomeworkId(task, index = 0) {
  return task?.id ? String(task.id) : `hw-${index + 1}`;
}

/** Distribute an integer point pool cleanly across `count` items (exact sum). */
export function distributePoints(total, count, explicitWeights = null) {
  if (!count || count <= 0 || total <= 0) return [];
  if (
    Array.isArray(explicitWeights)
    && explicitWeights.length === count
    && explicitWeights.every((n) => Number.isFinite(Number(n)) && Number(n) > 0)
  ) {
    const sum = explicitWeights.reduce((a, b) => a + Number(b), 0);
    if (Math.abs(sum - total) < 0.001) return explicitWeights.map((n) => Math.round(Number(n)));
    const scaled = explicitWeights.map((n) => Math.floor((Number(n) / sum) * total));
    let rem = total - scaled.reduce((a, b) => a + b, 0);
    for (let i = 0; rem > 0; i = (i + 1) % count, rem--) scaled[i]++;
    return scaled;
  }
  const base = Math.floor(total / count);
  let rem = total - base * count;
  return Array.from({ length: count }, () => {
    const extra = rem > 0 ? 1 : 0;
    if (rem > 0) rem--;
    return base + extra;
  });
}

/** Convert percentage (0..100) to standard academic letter grade using Unicode minus (−). */
export function letterGrade(pct) {
  const n = Math.round(Number(pct) || 0);
  if (n >= 93) return 'A';
  if (n >= 90) return 'A\u2212';
  if (n >= 87) return 'B+';
  if (n >= 83) return 'B';
  if (n >= 80) return 'B\u2212';
  if (n >= 77) return 'C+';
  if (n >= 73) return 'C';
  if (n >= 70) return 'C\u2212';
  if (n >= 60) return 'D';
  return 'F';
}

/** Extract standardized activity lists from a lesson spec. */
export function getLessonActivities(spec) {
  const readings = (spec?.hub?.readings?.publicLinks || spec?.hub?.readings?.items || []).map((r, i) => ({
    ...r,
    _id: getReadingId(r, i),
  }));
  const videos = (spec?.hub?.videos || []).map((v, i) => ({
    ...v,
    _id: getVideoId(v, i),
  }));
  const homework = (spec?.hub?.assignment?.tasks || []).map((t, i) => ({
    ...t,
    _id: getHomeworkId(t, i),
    scoring: t.scoring || (t.type === 'completion-task' ? 'completion' : 'correctness'),
  }));
  const quizQuestions = Array.isArray(spec?.quiz?.questions) && spec.quiz.questions.length
    ? spec.quiz.questions
    : ((spec?.deck?.slides || spec?.decks?.flatMap((d) => d.slides || []) || []).find((s) => s.type === 'quiz')?.questions || []);
  const totalSlides = Array.isArray(spec?.decks) && spec.decks.length
    ? spec.decks.reduce((sum, d) => sum + (d.slides?.length || 0), 0)
    : (spec?.deck?.slides?.length || spec?.slides?.length || 0);

  return { readings, videos, homework, quizQuestions, totalSlides };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function emptyLessonRecord() {
  return {
    lecture: { done: false, lastSlide: 0, totalSlides: 0, updatedAt: null },
    readings: {},
    videos: {},
    homework: {},
    quiz: null,
    cachedScore: null,
  };
}

/**
 * Create a namespaced, versioned Progress Store instance bound to `config`.
 *
 * @param {Object} [config]
 * @param {Object} [options]
 * @param {Storage} [options.storage] - Custom Storage implementation (defaults to `localStorage` or in-memory fallback)
 * @param {number} [options.courseLessonsWeight=0.75]
 * @param {number} [options.courseExamWeight=0.25]
 */
export function createProgressStore(config = {}, options = {}) {
  const storagePrefix = String(config?.storagePrefix || DEFAULT_DOMAIN_CONFIG.storagePrefix).trim();
  const rawWeights = config?.pedagogy?.gradeWeights || DEFAULT_DOMAIN_CONFIG.pedagogy.gradeWeights;
  const quizWeight = Number.isFinite(Number(rawWeights.quiz)) ? Number(rawWeights.quiz) : QUIZ_WEIGHT;
  const homeworkWeight = Number.isFinite(Number(rawWeights.homework)) ? Number(rawWeights.homework) : HOMEWORK_WEIGHT;
  const activitiesWeight = Number.isFinite(Number(rawWeights.activities)) ? Number(rawWeights.activities) : ACTIVITIES_WEIGHT;
  const totalWeight = quizWeight + homeworkWeight + activitiesWeight || 100;

  const courseLessonsWeight = Number.isFinite(Number(options.courseLessonsWeight))
    ? Number(options.courseLessonsWeight)
    : COURSE_LESSONS_WEIGHT;
  const courseExamWeight = Number.isFinite(Number(options.courseExamWeight))
    ? Number(options.courseExamWeight)
    : COURSE_EXAM_WEIGHT;

  const STORAGE_GRADEBOOK = resolveStorageKey(storagePrefix, 'gradebook.v1');
  const STORAGE_PLAYER = resolveStorageKey(storagePrefix, 'player.v1');
  const STORAGE_DONE = resolveStorageKey(storagePrefix, 'done');

  const backend = options.storage
    || (typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : createMemoryStorage());

  function readJson(key, fallback) {
    try {
      const raw = backend.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.error({
        code: 'LS_PROGRESS_READ_FAIL',
        component: 'progress-store',
        key,
        detail: err?.message || String(err),
      });
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      backend.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error({
        code: 'LS_PROGRESS_WRITE_FAIL',
        component: 'progress-store',
        key,
        detail: err?.message || String(err),
      });
    }
  }

  function getGradebook() {
    const raw = readJson(STORAGE_GRADEBOOK, null);
    if (raw && typeof raw === 'object') {
      return {
        version: 1,
        lessons: raw.lessons && typeof raw.lessons === 'object' ? raw.lessons : {},
        exams: raw.exams && typeof raw.exams === 'object' ? raw.exams : {},
      };
    }
    return { version: 1, lessons: {}, exams: {} };
  }

  function saveGradebook(gb) {
    writeJson(STORAGE_GRADEBOOK, gb);
  }

  function getLessonRecord(lessonId) {
    const gb = getGradebook();
    const base = emptyLessonRecord();
    const saved = gb.lessons[lessonId] || {};
    const playerAll = readJson(STORAGE_PLAYER, {});
    const playerState = playerAll[lessonId] || null;
    const doneSet = new Set(readJson(STORAGE_DONE, []));

    const rec = {
      ...base,
      ...saved,
      lecture: { ...base.lecture, ...(saved.lecture || {}) },
      readings: { ...(saved.readings || {}) },
      videos: { ...(saved.videos || {}) },
      homework: { ...(saved.homework || {}) },
      quiz: saved.quiz || playerState?.quiz || null,
      cachedScore: saved.cachedScore || null,
    };

    if (playerState) {
      if ((playerState.lastSlide || 0) > (rec.lecture.lastSlide || 0)) {
        rec.lecture.lastSlide = playerState.lastSlide;
      }
      if (playerState.lectureDone) rec.lecture.done = true;
    }
    if (doneSet.has(lessonId) && rec.quiz?.passed) {
      rec.lecture.done = true;
    }

    return rec;
  }

  function updateLessonRecord(lessonId, mutator) {
    const gb = getGradebook();
    const cur = getLessonRecord(lessonId);
    mutator(cur);
    gb.lessons[lessonId] = cur;
    saveGradebook(gb);
    return cur;
  }

  function computeLessonScore(spec, recordOverride = null) {
    if (!spec?.id) return null;
    const rec = recordOverride || getLessonRecord(spec.id);
    const { readings, videos, homework, quizQuestions, totalSlides } = getLessonActivities(spec);

    const hasReadings = readings.length > 0;
    const hasVideos = videos.length > 0;
    const hasHomework = homework.length > 0;
    const hasQuiz = quizQuestions.length > 0;

    const normQuiz = Math.round((quizWeight / totalWeight) * 100);
    const normHw = Math.round((homeworkWeight / totalWeight) * 100);
    const quizPool = hasQuiz ? normQuiz : 0;
    const hwPool = hasHomework ? normHw : 0;
    const actPool = 100 - quizPool - hwPool;

    let lecturePool = actPool;
    let readingsPool = 0;
    let videosPool = 0;
    if (hasReadings && hasVideos) {
      lecturePool = Math.round(actPool * 0.5);
      readingsPool = Math.round(actPool * 0.25);
      videosPool = actPool - lecturePool - readingsPool;
    } else if (hasReadings) {
      readingsPool = Math.round(actPool * 0.375);
      lecturePool = actPool - readingsPool;
    } else if (hasVideos) {
      videosPool = Math.round(actPool * 0.375);
      lecturePool = actPool - videosPool;
    }

    const reachedEnd = totalSlides > 0 && (rec.lecture.lastSlide >= totalSlides - 1);
    const lectureDone = Boolean(rec.lecture.done || reachedEnd);
    const lectureEarned = lectureDone ? lecturePool : 0;

    const readingWeights = distributePoints(readingsPool, readings.length);
    const readingItems = readings.map((r, i) => {
      const maxPts = readingWeights[i] || 0;
      const done = Boolean(rec.readings[r._id]?.done);
      return { id: r._id, title: r.title, maxPts, earnedPts: done ? maxPts : 0, done };
    });
    const readingsEarned = readingItems.reduce((s, x) => s + x.earnedPts, 0);

    const videoWeights = distributePoints(videosPool, videos.length);
    const videoItems = videos.map((v, i) => {
      const maxPts = videoWeights[i] || 0;
      const done = Boolean(rec.videos[v._id]?.done);
      return { id: v._id, title: v.title, maxPts, earnedPts: done ? maxPts : 0, done };
    });
    const videosEarned = videoItems.reduce((s, x) => s + x.earnedPts, 0);

    const explicitHwPts = homework.every((t) => Number.isFinite(Number(t.points)) && Number(t.points) > 0)
      ? homework.map((t) => Number(t.points))
      : null;
    const hwWeights = distributePoints(hwPool, homework.length, explicitHwPts);
    const homeworkItems = homework.map((t, i) => {
      const maxPts = hwWeights[i] || 0;
      const hRec = rec.homework[t._id] || null;
      const done = Boolean(hRec?.done);
      const rawRatio = Number(hRec?.ratio);
      const ratio = !hRec
        ? 0
        : (t.scoring === 'completion'
          ? (done ? 1 : 0)
          : (Number.isFinite(rawRatio) ? Math.max(0, Math.min(1, rawRatio)) : (done ? 1 : 0)));
      const earnedPts = hRec ? Math.round(ratio * maxPts) : 0;
      return {
        id: t._id,
        title: t.title,
        scoring: t.scoring,
        maxPts,
        earnedPts,
        ratio,
        done,
        attempted: Boolean(hRec),
        detail: hRec?.detail || '',
      };
    });
    const homeworkEarned = homeworkItems.reduce((s, x) => s + x.earnedPts, 0);

    const quizBest = rec.quiz?.total ? rec.quiz : null;
    const quizRatio = quizBest ? Math.max(0, Math.min(1, (quizBest.score || 0) / Math.max(1, quizBest.total))) : 0;
    const quizEarned = hasQuiz && quizBest ? Math.round(quizRatio * quizPool) : 0;
    const quizDone = Boolean(quizBest && (quizBest.passed || quizRatio >= 0.8));
    const quizAttempted = Boolean(quizBest);

    const earned = Math.min(100, lectureEarned + readingsEarned + videosEarned + homeworkEarned + quizEarned);
    const totalItems = 1 + readingItems.length + videoItems.length + homeworkItems.length + (hasQuiz ? 1 : 0);
    const completedItems = (lectureDone ? 1 : 0)
      + readingItems.filter((x) => x.done).length
      + videoItems.filter((x) => x.done).length
      + homeworkItems.filter((x) => x.done).length
      + (quizDone ? 1 : 0);

    const completed = totalItems > 0 && completedItems === totalItems;
    const started = completedItems > 0
      || (rec.lecture.lastSlide || 0) > 0
      || quizAttempted
      || homeworkItems.some((x) => x.attempted);

    return {
      lessonId: spec.id,
      earned,
      max: 100,
      pct: earned,
      letter: started ? letterGrade(earned) : '\u2014',
      completed,
      started,
      completedItems,
      totalItems,
      lecture: {
        done: lectureDone,
        earnedPts: lectureEarned,
        maxPts: lecturePool,
        lastSlide: rec.lecture.lastSlide || 0,
        totalSlides,
      },
      readings: { items: readingItems, earnedPts: readingsEarned, maxPts: readingsPool },
      videos: { items: videoItems, earnedPts: videosEarned, maxPts: videosPool },
      homework: { items: homeworkItems, earnedPts: homeworkEarned, maxPts: hwPool },
      quiz: {
        done: quizDone,
        attempted: quizAttempted,
        score: quizBest?.score || 0,
        total: quizQuestions.length,
        passed: Boolean(quizBest?.passed),
        earnedPts: quizEarned,
        maxPts: quizPool,
      },
    };
  }

  function cacheLessonScore(spec) {
    const score = computeLessonScore(spec);
    if (!score) return null;
    updateLessonRecord(spec.id, (cur) => {
      cur.cachedScore = {
        earned: score.earned,
        max: score.max,
        completed: score.completed,
        started: score.started,
        completedItems: score.completedItems,
        totalItems: score.totalItems,
        lectureDone: score.lecture.done,
        quizPts: score.quiz.earnedPts,
        hwPts: score.homework.earnedPts,
        updatedAt: new Date().toISOString(),
      };
    });
    if (score.completed) {
      const done = new Set(readJson(STORAGE_DONE, []));
      done.add(spec.id);
      writeJson(STORAGE_DONE, [...done]);
    }
    return score;
  }

  function getCachedLessonScore(lessonId) {
    const rec = getLessonRecord(lessonId);
    if (rec.cachedScore) return rec.cachedScore;
    const q = rec.quiz;
    const normQuiz = Math.round((quizWeight / totalWeight) * 100);
    const quizPts = q?.total ? Math.round(((q.score || 0) / Math.max(1, q.total)) * normQuiz) : 0;
    const lecturePts = rec.lecture.done ? Math.round((activitiesWeight / totalWeight) * 50) : 0;
    const earned = Math.min(100, quizPts + lecturePts);
    const started = Boolean(
      rec.lecture.lastSlide > 0
      || rec.lecture.done
      || q
      || Object.keys(rec.homework).length
      || Object.keys(rec.readings).length
      || Object.keys(rec.videos).length
    );
    return {
      earned,
      max: 100,
      completed: Boolean(rec.lecture.done && q?.passed),
      started,
      completedItems: (rec.lecture.done ? 1 : 0) + (q?.passed ? 1 : 0),
      totalItems: 0,
      lectureDone: Boolean(rec.lecture.done),
      quizPts,
      hwPts: 0,
    };
  }

  function recordLectureProgress(lessonId, { lastSlide = 0, totalSlides = 0, completed = false } = {}) {
    const isDone = Boolean(completed || (totalSlides > 0 && lastSlide >= totalSlides - 1));
    updateLessonRecord(lessonId, (cur) => {
      cur.lecture.lastSlide = Math.max(cur.lecture.lastSlide || 0, lastSlide);
      if (totalSlides > 0) cur.lecture.totalSlides = totalSlides;
      if (isDone) cur.lecture.done = true;
      cur.lecture.updatedAt = new Date().toISOString();
    });
    const allP = readJson(STORAGE_PLAYER, {});
    const curP = allP[lessonId] || { lastSlide: 0, verifiedChecks: [], quiz: null };
    allP[lessonId] = {
      ...curP,
      lastSlide: Math.max(curP.lastSlide || 0, lastSlide),
      lectureDone: Boolean(curP.lectureDone || isDone),
      updatedAt: new Date().toISOString(),
    };
    writeJson(STORAGE_PLAYER, allP);
  }

  function setReadingDone(lessonId, readingId, done = true, spec = null) {
    updateLessonRecord(lessonId, (cur) => {
      if (done) cur.readings[readingId] = { done: true, completedAt: new Date().toISOString() };
      else delete cur.readings[readingId];
    });
    return spec ? cacheLessonScore(spec) : null;
  }

  function setVideoDone(lessonId, videoId, done = true, spec = null) {
    updateLessonRecord(lessonId, (cur) => {
      if (done) cur.videos[videoId] = { done: true, completedAt: new Date().toISOString() };
      else delete cur.videos[videoId];
    });
    return spec ? cacheLessonScore(spec) : null;
  }

  function saveHomeworkResult(
    lessonId,
    hwId,
    { done = true, ratio = 1, scoring = 'correctness', detail = '', state = null } = {},
    spec = null
  ) {
    updateLessonRecord(lessonId, (cur) => {
      const prev = cur.homework[hwId];
      const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
      const bestRatio = prev ? Math.max(prev.ratio || 0, clamped) : clamped;
      cur.homework[hwId] = {
        done: Boolean(done || prev?.done),
        ratio: bestRatio,
        lastRatio: clamped,
        scoring,
        detail,
        state: state !== null ? state : (prev?.state || null),
        updatedAt: new Date().toISOString(),
      };
    });
    return spec ? cacheLessonScore(spec) : null;
  }

  function saveQuizScore(
    lessonId,
    { score, total, passRatio = 0.8, submittedAt = new Date().toISOString() },
    spec = null
  ) {
    const passed = score / Math.max(1, total) >= passRatio;
    updateLessonRecord(lessonId, (cur) => {
      const prevBest = cur.quiz?.score || 0;
      cur.quiz = {
        score: Math.max(prevBest, score),
        lastScore: score,
        total,
        passed: passed || Boolean(cur.quiz?.passed),
        submittedAt,
      };
    });

    const allP = readJson(STORAGE_PLAYER, {});
    const curP = allP[lessonId] || { lastSlide: 0, verifiedChecks: [], quiz: null };
    const prevBest = curP.quiz?.score || 0;
    allP[lessonId] = {
      ...curP,
      quiz: {
        score: Math.max(prevBest, score),
        lastScore: score,
        total,
        passed: passed || Boolean(curP.quiz?.passed),
        submittedAt,
      },
      updatedAt: submittedAt,
    };
    writeJson(STORAGE_PLAYER, allP);

    return spec ? cacheLessonScore(spec) : null;
  }

  function getCourseExam(courseId) {
    const gb = getGradebook();
    return gb.exams[courseId] || null;
  }

  function saveCourseExam(courseId, { score, total = 50, submittedAt = new Date().toISOString() }) {
    const gb = getGradebook();
    const prev = gb.exams[courseId];
    const pct = Math.round((score / Math.max(1, total)) * 100);
    const bestScore = prev ? Math.max(prev.score || 0, score) : score;
    const bestPct = Math.round((bestScore / Math.max(1, total)) * 100);
    gb.exams[courseId] = {
      score: bestScore,
      lastScore: score,
      total,
      pct: bestPct,
      lastPct: pct,
      passed: bestPct >= 70,
      submittedAt,
    };
    saveGradebook(gb);
    return gb.exams[courseId];
  }

  function computeCourseGrade(courseId, liveLessonIds = []) {
    const exam = getCourseExam(courseId);
    const perLesson = liveLessonIds.map((id) => ({ id, ...getCachedLessonScore(id) }));
    const completedLessons = perLesson.filter((l) => l.completed).length;
    const startedLessons = perLesson.filter((l) => l.started || l.earned > 0);
    const totalEarnedLessonPts = perLesson.reduce((s, l) => s + (l.earned || 0), 0);
    const totalPossibleLessonPts = perLesson.length * 100;

    const startedAvgPct = startedLessons.length
      ? startedLessons.reduce((s, l) => s + l.earned, 0) / startedLessons.length
      : null;
    const allLessonsAvgPct = perLesson.length ? (totalEarnedLessonPts / totalPossibleLessonPts) * 100 : 0;

    let gradePct = null;
    const hasExam = Boolean(exam && exam.total > 0);
    if (startedAvgPct !== null && hasExam) {
      gradePct = Math.round(startedAvgPct * courseLessonsWeight + exam.pct * courseExamWeight);
    } else if (startedAvgPct !== null) {
      gradePct = Math.round(startedAvgPct);
    } else if (hasExam) {
      gradePct = exam.pct;
    }

    return {
      courseId,
      liveCount: perLesson.length,
      completedLessons,
      startedCount: startedLessons.length,
      totalEarnedLessonPts,
      totalPossibleLessonPts,
      lessonsAvgPct: startedAvgPct !== null ? Math.round(startedAvgPct) : 0,
      allLessonsAvgPct: Math.round(allLessonsAvgPct),
      exam,
      hasExam,
      gradePct,
      letter: gradePct !== null ? letterGrade(gradePct) : '\u2014',
      perLesson,
    };
  }

  function resetAll() {
    try {
      backend.removeItem(STORAGE_GRADEBOOK);
      backend.removeItem(STORAGE_PLAYER);
      backend.removeItem(STORAGE_DONE);
    } catch (err) {
      console.error({
        code: 'LS_PROGRESS_RESET_FAIL',
        component: 'progress-store',
        detail: err?.message || String(err),
      });
    }
  }

  return {
    storagePrefix,
    keys: {
      gradebook: STORAGE_GRADEBOOK,
      player: STORAGE_PLAYER,
      done: STORAGE_DONE,
    },
    weights: {
      quiz: quizWeight,
      homework: homeworkWeight,
      activities: activitiesWeight,
      courseLessons: courseLessonsWeight,
      courseExam: courseExamWeight,
    },
    getGradebook,
    getLessonRecord,
    getLessonActivities,
    computeLessonScore,
    cacheLessonScore,
    getCachedLessonScore,
    recordLectureProgress,
    setReadingDone,
    setVideoDone,
    saveHomeworkResult,
    saveQuizScore,
    getCourseExam,
    saveCourseExam,
    computeCourseGrade,
    letterGrade,
    distributePoints,
    getReadingId,
    getVideoId,
    getHomeworkId,
    resetAll,
  };
}

let defaultStore = createProgressStore(DEFAULT_DOMAIN_CONFIG);

/** Reconfigure the default module-level progress store from a loaded domain.config. */
export function configureDefaultProgressStore(config, options) {
  defaultStore = createProgressStore(config, options);
  return defaultStore;
}

export const getGradebook = () => defaultStore.getGradebook();
export const getLessonRecord = (lessonId) => defaultStore.getLessonRecord(lessonId);
export const computeLessonScore = (spec, rec) => defaultStore.computeLessonScore(spec, rec);
export const cacheLessonScore = (spec) => defaultStore.cacheLessonScore(spec);
export const getCachedLessonScore = (lessonId) => defaultStore.getCachedLessonScore(lessonId);
export const recordLectureProgress = (lessonId, data) => defaultStore.recordLectureProgress(lessonId, data);
export const setReadingDone = (lessonId, readingId, done, spec) => defaultStore.setReadingDone(lessonId, readingId, done, spec);
export const setVideoDone = (lessonId, videoId, done, spec) => defaultStore.setVideoDone(lessonId, videoId, done, spec);
export const saveHomeworkResult = (lessonId, hwId, data, spec) => defaultStore.saveHomeworkResult(lessonId, hwId, data, spec);
export const saveQuizScore = (lessonId, data, spec) => defaultStore.saveQuizScore(lessonId, data, spec);
export const getCourseExam = (courseId) => defaultStore.getCourseExam(courseId);
export const saveCourseExam = (courseId, data) => defaultStore.saveCourseExam(courseId, data);
export const computeCourseGrade = (courseId, liveIds) => defaultStore.computeCourseGrade(courseId, liveIds);
