import { computed, inject } from '@angular/core';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { concatMap, filter, forkJoin, from, map, pipe, switchMap, tap, toArray } from 'rxjs';
import {
  ExamImportFiles,
  GeneratedImportResult,
  ImportedExam,
  ParsedExam,
} from '../../common/models/exam-import.model';
import { NotificationService } from '../../common/services/notification.service';
import { parseOfficialExam } from '../../common/utils/parse-official-exam';
import { READ_PDF_TEXT } from '../../common/utils/read-pdf-text';
import { ExamService } from '../services/exam.service';
import { SyllabusService } from '../services/syllabus.service';
import { InviteService } from '../services/invite.service';
import { AdminUserService } from '../services/admin-user.service';
import { AdminUser, PasswordResetLink } from '../../common/models/admin-user.model';
import { Invite } from '../../common/models/invite.model';
import {
  CourseBlock,
  CourseMaterialUpload,
  SyllabusBlock,
} from '../../common/models/syllabus.model';
import { MaterialsService } from '../services/materials.service';

interface AdminState {
  examName: string;
  parsedExam: ParsedExam | null;
  syllabusBlocks: SyllabusBlock[];
  isReading: boolean;
  isImporting: boolean;
  importedExams: ImportedExam[];
  isLoadingImported: boolean;
  examToDeleteId: number | null;
  isDeleting: boolean;
  generatedResult: GeneratedImportResult | null;
  isImportingGenerated: boolean;
  invites: Invite[];
  isLoadingInvites: boolean;
  isCreatingInvite: boolean;
  createdInviteCode: string | null;
  revokingInviteCode: string | null;
  users: AdminUser[];
  isLoadingUsers: boolean;
  creatingResetUserId: number | null;
  passwordReset: (PasswordResetLink & { userId: number }) | null;
  courseBlocks: CourseBlock[];
  isUploadingMaterials: boolean;
  error:
    | 'loadingCourseBlocks'
    | 'uploadingMaterials'
    | 'loadingUsers'
    | 'creatingReset'
    | 'reading'
    | 'importing'
    | 'loadingImported'
    | 'deleting'
    | 'importingGenerated'
    | 'loadingInvites'
    | 'creatingInvite'
    | 'revokingInvite'
    | null;
}

export const AdminStore = signalStore(
  withState<AdminState>({
    examName: '',
    parsedExam: null,
    syllabusBlocks: [],
    isReading: false,
    isImporting: false,
    importedExams: [],
    isLoadingImported: false,
    examToDeleteId: null,
    isDeleting: false,
    generatedResult: null,
    isImportingGenerated: false,
    invites: [],
    isLoadingInvites: false,
    isCreatingInvite: false,
    createdInviteCode: null,
    revokingInviteCode: null,
    users: [],
    isLoadingUsers: false,
    creatingResetUserId: null,
    passwordReset: null,
    courseBlocks: [],
    isUploadingMaterials: false,
    error: null,
  }),
  withComputed(({ parsedExam, importedExams, examToDeleteId }) => ({
    examToDelete: computed(() => importedExams().find(({ id }) => id === examToDeleteId())),
    importSummary: computed(() => {
      const questions = parsedExam()?.questions ?? [];
      return {
        questions: questions.filter(({ isReserve }) => !isReserve).length,
        reserve: questions.filter(({ isReserve }) => isReserve).length,
        voided: questions.filter(({ isVoided }) => isVoided).length,
        withoutTopic: questions.filter(({ topicId }) => topicId === null).length,
      };
    }),
    canImport: computed(() => !!parsedExam()?.questions.length && !parsedExam()?.errors.length),
  })),
  withMethods(
    (
      store,
      examService = inject(ExamService),
      syllabusService = inject(SyllabusService),
      inviteService = inject(InviteService),
      adminUserService = inject(AdminUserService),
      notificationService = inject(NotificationService),
      materialsService = inject(MaterialsService),
      readPdfText = inject(READ_PDF_TEXT),
    ) => ({
      read: rxMethod<ExamImportFiles & { name: string }>(
        pipe(
          tap(({ name }) =>
            patchState(store, { examName: name, parsedExam: null, isReading: true, error: null }),
          ),
          switchMap(({ questionnaire, answerKey }) =>
            forkJoin([from(readPdfText(questionnaire)), from(readPdfText(answerKey))]).pipe(
              map(([questionnaireText, answerKeyText]) =>
                parseOfficialExam(questionnaireText, answerKeyText),
              ),
              switchMap((parsedExam) =>
                forkJoin([
                  examService.classifyQuestions(parsedExam.questions),
                  syllabusService.getBlocks(),
                ]).pipe(
                  map(([topicIds, syllabusBlocks]) => ({
                    syllabusBlocks,
                    parsedExam: {
                      ...parsedExam,
                      questions: parsedExam.questions.map((question, i) => ({
                        ...question,
                        topicId: topicIds[i] ?? null,
                      })),
                    },
                  })),
                ),
              ),
              tapResponse({
                next: ({ parsedExam, syllabusBlocks }) =>
                  patchState(store, { parsedExam, syllabusBlocks, isReading: false }),
                error: () => patchState(store, { isReading: false, error: 'reading' }),
              }),
            ),
          ),
        ),
      ),
      importExam: rxMethod<void>(
        pipe(
          map(() => store.parsedExam()),
          filter((parsedExam): parsedExam is ParsedExam => !!parsedExam),
          tap(() => patchState(store, { isImporting: true, error: null })),
          switchMap(({ questions }) =>
            examService.importOfficialExam(store.examName(), questions).pipe(
              tapResponse({
                next: (exam) => {
                  patchState(store, {
                    parsedExam: null,
                    examName: '',
                    isImporting: false,
                    importedExams: [exam, ...store.importedExams()],
                  });
                  notificationService.success('admin.import.imported');
                },
                error: () => patchState(store, { isImporting: false, error: 'importing' }),
              }),
            ),
          ),
        ),
      ),
      loadImported: rxMethod<void>(
        pipe(
          tap(() => patchState(store, { isLoadingImported: true, error: null })),
          switchMap(() =>
            examService.getImportedExams().pipe(
              tapResponse({
                next: (importedExams) =>
                  patchState(store, { importedExams, isLoadingImported: false }),
                error: () =>
                  patchState(store, { isLoadingImported: false, error: 'loadingImported' }),
              }),
            ),
          ),
        ),
      ),
      importGenerated: rxMethod<File[]>(
        pipe(
          tap(() =>
            patchState(store, { isImportingGenerated: true, generatedResult: null, error: null }),
          ),
          switchMap((files) =>
            from(Promise.all(files.map((file) => file.text()))).pipe(
              map((texts) => texts.flatMap((text) => JSON.parse(text) as unknown[])),
              switchMap((questions) => examService.importGeneratedQuestions(questions)),
              tapResponse({
                next: (generatedResult) =>
                  patchState(store, { generatedResult, isImportingGenerated: false }),
                error: () =>
                  patchState(store, { isImportingGenerated: false, error: 'importingGenerated' }),
              }),
            ),
          ),
        ),
      ),
      deleteExam: rxMethod<void>(
        pipe(
          map(() => store.examToDeleteId()),
          filter((examId): examId is number => examId !== null),
          tap(() => patchState(store, { isDeleting: true, error: null })),
          switchMap((examId) =>
            examService.deleteImportedExam(examId).pipe(
              tapResponse({
                next: () => {
                  patchState(store, {
                    importedExams: store.importedExams().filter(({ id }) => id !== examId),
                    examToDeleteId: null,
                    isDeleting: false,
                  });
                  notificationService.success('admin.imported.deleted');
                },
                error: () => patchState(store, { isDeleting: false, error: 'deleting' }),
              }),
            ),
          ),
        ),
      ),
      loadInvites: rxMethod<void>(
        pipe(
          tap(() => patchState(store, { isLoadingInvites: true, error: null })),
          switchMap(() =>
            inviteService.getInvites().pipe(
              tapResponse({
                next: (invites) => patchState(store, { invites, isLoadingInvites: false }),
                error: () =>
                  patchState(store, { isLoadingInvites: false, error: 'loadingInvites' }),
              }),
            ),
          ),
        ),
      ),
      createInvite: rxMethod<void>(
        pipe(
          tap(() => patchState(store, { isCreatingInvite: true, error: null })),
          switchMap(() =>
            inviteService.createInvite().pipe(
              tap(({ code }) => patchState(store, { createdInviteCode: code })),
              switchMap(() => inviteService.getInvites()),
              tapResponse({
                next: (invites) => patchState(store, { invites, isCreatingInvite: false }),
                error: () =>
                  patchState(store, { isCreatingInvite: false, error: 'creatingInvite' }),
              }),
            ),
          ),
        ),
      ),
      revokeInvite: rxMethod<string>(
        pipe(
          tap((code) => patchState(store, { revokingInviteCode: code, error: null })),
          switchMap((code) =>
            inviteService.revokeInvite(code).pipe(
              tapResponse({
                next: () =>
                  patchState(store, ({ invites, createdInviteCode }) => ({
                    invites: invites.filter((invite) => invite.code !== code),
                    createdInviteCode: createdInviteCode === code ? null : createdInviteCode,
                    revokingInviteCode: null,
                  })),
                error: () =>
                  patchState(store, { revokingInviteCode: null, error: 'revokingInvite' }),
              }),
            ),
          ),
        ),
      ),
      loadUsers: rxMethod<void>(
        pipe(
          tap(() => patchState(store, { isLoadingUsers: true, error: null })),
          switchMap(() =>
            adminUserService.getUsers().pipe(
              tapResponse({
                next: (users) => patchState(store, { users, isLoadingUsers: false }),
                error: () => patchState(store, { isLoadingUsers: false, error: 'loadingUsers' }),
              }),
            ),
          ),
        ),
      ),
      createPasswordReset: rxMethod<number>(
        pipe(
          tap((userId) =>
            patchState(store, { creatingResetUserId: userId, passwordReset: null, error: null }),
          ),
          switchMap((userId) =>
            adminUserService.createPasswordReset(userId).pipe(
              tapResponse({
                next: (reset) =>
                  patchState(store, {
                    passwordReset: { ...reset, userId },
                    creatingResetUserId: null,
                  }),
                error: () =>
                  patchState(store, { creatingResetUserId: null, error: 'creatingReset' }),
              }),
            ),
          ),
        ),
      ),
      loadCourseBlocks: rxMethod<string>(
        pipe(
          tap(() => patchState(store, { courseBlocks: [], error: null })),
          switchMap((oppositionId) =>
            syllabusService.getCourseBlocks(oppositionId).pipe(
              tapResponse({
                next: (courseBlocks) => patchState(store, { courseBlocks }),
                error: () => patchState(store, { error: 'loadingCourseBlocks' }),
              }),
            ),
          ),
        ),
      ),
      uploadCourseMaterials: rxMethod<CourseMaterialUpload>(
        pipe(
          tap(() => patchState(store, { isUploadingMaterials: true, error: null })),
          concatMap(({ topicId, oppositionId, files }) =>
            from(files).pipe(
              concatMap((file) => materialsService.uploadMaterial(topicId, file, oppositionId)),
              toArray(),
              tapResponse({
                next: () => {
                  patchState(store, { isUploadingMaterials: false });
                  notificationService.success('admin.materials.uploaded');
                },
                error: () =>
                  patchState(store, { isUploadingMaterials: false, error: 'uploadingMaterials' }),
              }),
            ),
          ),
        ),
      ),
      openDeleteModal(examToDeleteId: number): void {
        patchState(store, { examToDeleteId });
      },
      closeDeleteModal(): void {
        patchState(store, { examToDeleteId: null });
      },
      setQuestionTopic({ index, topicId }: { index: number; topicId: number | null }): void {
        const parsedExam = store.parsedExam();
        if (!parsedExam) return;
        patchState(store, {
          parsedExam: {
            ...parsedExam,
            questions: parsedExam.questions.map((question, i) =>
              i === index ? { ...question, topicId } : question,
            ),
          },
        });
      },
      discard(): void {
        patchState(store, { parsedExam: null, examName: '', error: null });
      },
    }),
  ),
);
