import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Button } from '../../../common/components/button/button';
import { CourseBlock, CourseMaterialUpload } from '../../../common/models/syllabus.model';
import { VISIBLE_OPPOSITIONS } from '../../services/mock-oppositions';

@Component({
  selector: 'app-course-material-form',
  imports: [ReactiveFormsModule, TranslatePipe, Button],
  template: `
    <form class="d-flex flex-column gap-3" [formGroup]="form" (ngSubmit)="submit(fileInput)">
      <label class="d-flex flex-column gap-1 fw-bold">
        {{ 'admin.materials.course' | translate }}
        <select class="form-select" formControlName="oppositionId">
          <option value="" disabled>{{ 'admin.materials.chooseCourse' | translate }}</option>
          @for (opposition of oppositions; track opposition.id) {
            <option [value]="opposition.id">{{ opposition.name }}</option>
          }
        </select>
      </label>
      <label class="d-flex flex-column gap-1 fw-bold">
        {{ 'admin.materials.topic' | translate }}
        <select class="form-select" formControlName="topicId">
          <option [ngValue]="null" disabled>{{ 'admin.materials.chooseTopic' | translate }}</option>
          @for (block of blocks(); track block.id) {
            <optgroup [label]="block.label + ' · ' + block.name">
              @for (topic of block.topics; track topic.id) {
                <option [ngValue]="topic.id">{{ topic.number }}. {{ topic.name }}</option>
              }
            </optgroup>
          }
        </select>
      </label>
      <div class="form-check">
        <input
          id="material-shared"
          class="form-check-input"
          type="checkbox"
          formControlName="isShared" />
        <label class="form-check-label" for="material-shared">
          {{ 'admin.materials.shared' | translate }}
        </label>
      </div>
      <label class="d-flex flex-column gap-1 fw-bold">
        {{ 'admin.materials.files' | translate }}
        <input
          #fileInput
          class="form-control"
          type="file"
          accept="application/pdf"
          multiple
          [disabled]="isUploading()"
          (change)="pick(fileInput)" />
      </label>
      <button
        app-button
        type="submit"
        class="align-self-start"
        icon="upload"
        [isLoading]="isUploading()"
        [disabled]="isUploading() || form.invalid || !files().length">
        {{ 'admin.materials.upload' | translate }}
      </button>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseMaterialForm {
  readonly blocks = input.required<CourseBlock[]>();
  readonly isUploading = input.required<boolean>();
  readonly courseChanged = output<string>();
  readonly submitted = output<CourseMaterialUpload>();

  protected readonly oppositions = VISIBLE_OPPOSITIONS;
  protected readonly files = signal<File[]>([]);
  protected readonly form = inject(NonNullableFormBuilder).group({
    oppositionId: ['', Validators.required],
    topicId: [null as number | null, Validators.required],
    isShared: [false],
  });

  constructor() {
    this.form.controls.oppositionId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((oppositionId) => {
        this.form.controls.topicId.reset();
        this.courseChanged.emit(oppositionId);
      });
    effect(() =>
      this.isUploading()
        ? this.form.disable({ emitEvent: false })
        : this.form.enable({ emitEvent: false }),
    );
  }

  protected pick(fileInput: HTMLInputElement): void {
    this.files.set([...(fileInput.files ?? [])]);
  }

  protected submit(fileInput: HTMLInputElement): void {
    const { oppositionId, topicId, isShared } = this.form.getRawValue();
    if (topicId === null || !this.files().length) return;
    this.submitted.emit({
      topicId,
      oppositionId: isShared ? null : oppositionId,
      files: this.files(),
    });
    this.files.set([]);
    fileInput.value = '';
  }
}
