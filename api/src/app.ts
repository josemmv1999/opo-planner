import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { accountRoutes } from './auth/account.routes.ts';
import { adminInvitesRoutes } from './auth/admin-invites.routes.ts';
import { adminUsersRoutes } from './auth/admin-users.routes.ts';
import { AUTH_LIMIT } from './auth/auth-limiter.ts';
import { authRoutes } from './auth/auth.routes.ts';
import { adminExamsRoutes } from './exams/admin-exams.routes.ts';
import { adminQuestionsRoutes } from './exams/admin-questions.routes.ts';
import { examAttemptsRoutes } from './exams/exam-attempts.routes.ts';
import { examsRoutes } from './exams/exams.routes.ts';
import { flashcardsRoutes } from './progress/flashcards.routes.ts';
import { homeRoutes } from './progress/home.routes.ts';
import { plannerRoutes } from './progress/planner.routes.ts';
import { studiedTopicsRoutes } from './progress/studied-topics.routes.ts';
import { topicResultsRoutes } from './progress/topic-results.routes.ts';
import { syllabusRoutes } from './syllabus/syllabus.routes.ts';
import { questionsRoutes } from './exams/questions.routes.ts';
import { UPLOADS_DIR } from './database.ts';
import { annotationsRoutes } from './notes/annotations.routes.ts';
import { notesRoutes } from './notes/notes.routes.ts';
import { adminMaterialsRoutes } from './materials/admin-materials.routes.ts';
import { materialAnnotationsRoutes } from './materials/material-annotations.routes.ts';
import { materialsRoutes } from './materials/materials.routes.ts';

// TRUST_PROXY is a hop count, a boolean or an Express address list.
const toTrustProxy = (value: string): boolean | number | string =>
  value === 'true' || value === 'false' ? value === 'true' : Number(value) || value;

export const createApp = (
  database: DatabaseSync,
  webDir?: string,
  uploadsDir = UPLOADS_DIR,
  { authLimit = AUTH_LIMIT }: { authLimit?: number } = {},
) => {
  const app = express();
  if (process.env.TRUST_PROXY) app.set('trust proxy', toTrustProxy(process.env.TRUST_PROXY));
  app.use(express.json({ limit: '5mb' }));
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', authRoutes(database, authLimit));
  app.use('/api/account', accountRoutes(database));
  app.use('/api/admin/invites', adminInvitesRoutes(database));
  app.use('/api/admin/users', adminUsersRoutes(database));
  app.use('/api/admin/exams', adminExamsRoutes(database));
  app.use('/api/admin/questions', adminQuestionsRoutes(database));
  app.use('/api/exams', examsRoutes(database));
  app.use('/api/exam-attempts', examAttemptsRoutes(database));
  app.use('/api/syllabus', syllabusRoutes(database));
  app.use('/api/questions', questionsRoutes(database));
  app.use('/api/topic-results', topicResultsRoutes(database));
  app.use('/api/studied-topics', studiedTopicsRoutes(database));
  app.use('/api/home', homeRoutes(database));
  app.use('/api/planner', plannerRoutes(database));
  app.use('/api/flashcards', flashcardsRoutes(database));
  app.use('/api/notes/:noteId/annotations', annotationsRoutes(database));
  app.use('/api/notes', notesRoutes(database, uploadsDir));
  app.use('/api/admin/materials', adminMaterialsRoutes(database, uploadsDir));
  app.use('/api/materials/:materialId/annotations', materialAnnotationsRoutes(database));
  app.use('/api/materials', materialsRoutes(database, uploadsDir));
  if (webDir) {
    app.use(express.static(webDir));
    app.use((req, res, next) =>
      req.method === 'GET' && !req.path.startsWith('/api/')
        ? res.sendFile(join(webDir, 'index.html'))
        : next(),
    );
  }
  return app;
};
