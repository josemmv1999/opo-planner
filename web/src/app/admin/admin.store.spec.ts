import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Invite } from '../../common/models/invite.model';
import { ParsedQuestion } from '../../common/models/exam-import.model';
import { NotificationService } from '../../common/services/notification.service';
import { READ_PDF_TEXT } from '../../common/utils/read-pdf-text';
import { ExamService } from '../services/exam.service';
import { SyllabusService } from '../services/syllabus.service';
import { InviteService } from '../services/invite.service';
import { AdminUserService } from '../services/admin-user.service';
import { MaterialsService } from '../services/materials.service';
import { AdminStore } from './admin.store';

const QUESTIONNAIRE = `PRIMERA PARTE
1. ¿Quién sanciona las leyes?
a) El Rey. b) El Gobierno.
c) El Congreso. d) El Senado.
2. ¿Cuántos artículos tiene la Constitución?
a) 155. b) 169.
c) 176. d) 184.
Preguntas de reserva
1. ¿Quién nombra al Presidente del Gobierno?
a) El Rey. b) El Congreso.
c) El Senado. d) El Consejo de Ministros.`;

const pdf = (text: string): File => new File([text], 'exam.pdf');

const importGeneratedQuestions = vi.fn((questions: unknown[]) =>
  of({ imported: questions.length - 1, errors: [{ index: 0, reason: 'duplicate' as const }] }),
);

const invite = (code: string): Invite => ({
  code,
  status: 'pending',
  createdBy: 'admin@example.com',
  expiresAt: '',
  usedBy: null,
  usedAt: null,
});
const getInvites = vi.fn(() => of([invite('new'), invite('old')]));
const revokeInvite = vi.fn(() => of(undefined));

const uploadMaterial = vi.fn(() => of({}));

const createPasswordReset = vi.fn(() => of({ token: 'token', expiresAt: '' }));

describe('AdminStore', () => {
  let store: InstanceType<typeof AdminStore>;
  const importOfficialExam = vi.fn((name: string, questions: ParsedQuestion[]) =>
    of({ id: 1000, name, importedAt: '', questions }),
  );

  const read = async (answerKey: string): Promise<void> => {
    store.read({
      name: 'Convocatoria 2025',
      questionnaire: pdf(QUESTIONNAIRE),
      answerKey: pdf(answerKey),
    });
    await vi.waitFor(() => expect(store.isReading()).toBe(false));
  };

  const deleteImportedExam = vi.fn(() => of(undefined));
  const classifyQuestions = (questions: ParsedQuestion[]) => of(questions.map(() => 3));
  const getImportedExams = () =>
    of([
      { id: 1000, name: 'A', importedAt: '', questions: [] },
      { id: 1001, name: 'B', importedAt: '', questions: [] },
    ]);

  beforeEach(() => {
    importOfficialExam.mockClear();
    TestBed.configureTestingModule({
      providers: [
        AdminStore,
        {
          provide: ExamService,
          useValue: {
            importOfficialExam,
            getImportedExams,
            deleteImportedExam,
            classifyQuestions,
            importGeneratedQuestions,
          },
        },
        {
          provide: InviteService,
          useValue: {
            getInvites,
            createInvite: () => of({ code: 'new', expiresAt: '' }),
            revokeInvite,
          },
        },
        {
          provide: AdminUserService,
          useValue: { getUsers: () => of([]), createPasswordReset },
        },
        { provide: SyllabusService, useValue: { getBlocks: () => of([]) } },
        { provide: MaterialsService, useValue: { uploadMaterial } },
        { provide: NotificationService, useValue: { success: vi.fn() } },
        { provide: READ_PDF_TEXT, useValue: (file: File) => file.text() },
      ],
    });
    store = TestBed.inject(AdminStore);
  });

  it('reads both PDFs and summarises the exam', async () => {
    await read('Primera parte\n1. a\n2. ANULADA\nPreguntas de reserva\n1. a');
    expect(store.importSummary()).toEqual({ questions: 2, reserve: 1, voided: 1, withoutTopic: 0 });
    expect(store.canImport()).toBe(true);
  });

  it('does not allow importing an exam with errors', async () => {
    await read('Primera parte\n1. a');
    expect(store.parsedExam()?.errors.length).toBe(2);
    expect(store.canImport()).toBe(false);
  });

  it('imports the reviewed exam with its name and clears the review', async () => {
    await read('Primera parte\n1. a\n2. b\nPreguntas de reserva\n1. a');
    store.importExam();
    expect(importOfficialExam).toHaveBeenCalledWith('Convocatoria 2025', expect.any(Array));
    expect(store.parsedExam()).toBeNull();
  });

  it('deletes the confirmed imported exam', async () => {
    store.loadImported();
    await vi.waitFor(() => expect(store.importedExams().length).toBe(2));
    store.openDeleteModal(1000);
    store.deleteExam();
    expect(deleteImportedExam).toHaveBeenCalledWith(1000);
    expect(store.importedExams().map(({ id }) => id)).toEqual([1001]);
    expect(store.examToDelete()).toBeUndefined();
  });

  it('suggests a topic for each question and lets the admin change it', async () => {
    await read('Primera parte\n1. a\n2. b\nPreguntas de reserva\n1. a');
    expect(store.parsedExam()?.questions.map(({ topicId }) => topicId)).toEqual([3, 3, 3]);
    store.setQuestionTopic({ index: 1, topicId: null });
    expect(store.parsedExam()?.questions[1].topicId).toBeNull();
    expect(store.importSummary().withoutTopic).toBe(1);
  });

  it('imports the questions of every generated JSON file together', async () => {
    const file = (questions: unknown[]) =>
      new File([JSON.stringify(questions)], 'preguntas.json', { type: 'application/json' });
    store.importGenerated([
      file([{ statement: 'A' }]),
      file([{ statement: 'B' }, { statement: 'C' }]),
    ]);
    await vi.waitFor(() => expect(store.generatedResult()).not.toBeNull());
    expect(importGeneratedQuestions).toHaveBeenCalledWith([
      { statement: 'A' },
      { statement: 'B' },
      { statement: 'C' },
    ]);
    expect(store.generatedResult()?.imported).toBe(2);
  });

  it('reports files that are not valid JSON', async () => {
    store.importGenerated([new File(['no es json'], 'mal.json')]);
    await vi.waitFor(() => expect(store.error()).toBe('importingGenerated'));
    expect(store.isImportingGenerated()).toBe(false);
  });

  it('keeps the new invite to show its link and reloads the list', () => {
    store.createInvite();
    expect(store.createdInviteCode()).toBe('new');
    expect(store.invites().map(({ code }) => code)).toEqual(['new', 'old']);
    expect(store.isCreatingInvite()).toBe(false);
  });

  it('removes a revoked invite and hides its link', () => {
    store.createInvite();
    store.revokeInvite('new');
    expect(revokeInvite).toHaveBeenCalledWith('new');
    expect(store.invites().map(({ code }) => code)).toEqual(['old']);
    expect(store.createdInviteCode()).toBeNull();
  });

  it('keeps the reset link of the chosen user', () => {
    store.createPasswordReset(7);
    expect(createPasswordReset).toHaveBeenCalledWith(7);
    expect(store.passwordReset()).toEqual({ userId: 7, token: 'token', expiresAt: '' });
    expect(store.creatingResetUserId()).toBeNull();
  });

  it('uploads every file to the chosen topic and course', () => {
    const files = [pdf('a'), pdf('b')];
    store.uploadCourseMaterials({ topicId: 3, oppositionId: 'age-c1', files });
    expect(uploadMaterial.mock.calls).toEqual(files.map((file) => [3, file, 'age-c1']));
    expect(store.isUploadingMaterials()).toBe(false);
  });
});
