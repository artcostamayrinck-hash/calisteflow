import { useState } from 'react';
import type { PersonalExercise, PersonalExercisePhoto } from '../../data/personalExercises';

interface Props {
  exercise: PersonalExercise;
  photo?: PersonalExercisePhoto;
  /** Lista usa miniatura; ficha/player usam proporção grande. */
  variant?: 'thumb' | 'large';
  /** Miniatura ao lado do nome: o texto já nomeia o item, então alt fica vazio. */
  decorative?: boolean;
}

/** Foto real do diretor; ausência ou erro cai num bloco neutro rotulado. */
export function PersonalExercisePhotoBlock({ exercise, photo, variant = 'large', decorative = false }: Props) {
  const [failed, setFailed] = useState(false);
  const initial = exercise.name.trim().charAt(0).toUpperCase() || '?';

  if (photo && !failed) {
    return (
      <img
        src={photo.src}
        alt={decorative ? '' : (photo.alt || exercise.name)}
        width={photo.width}
        height={photo.height}
        loading={variant === 'thumb' ? 'lazy' : 'eager'}
        onError={() => setFailed(true)}
        className={variant === 'thumb' ? 'w-12 h-12 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] object-cover' : 'w-full rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] object-cover aspect-[4/3]'}
      />
    );
  }

  if (variant === 'thumb') {
    return (
      <span aria-hidden="true" className="w-12 h-12 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] flex items-center justify-center cf-display text-[1rem] font-bold text-[var(--cf-muted)]">
        {initial}
      </span>
    );
  }

  return (
    <div data-photo-state="missing" className="w-full aspect-[4/3] rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] flex flex-col items-center justify-center p-3 text-center">
      <p className="cf-display text-[1rem] font-bold text-[var(--cf-text)] break-words">{exercise.name}</p>
      <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1">Foto ainda não enviada</p>
      <p className="text-[0.8125rem] text-[var(--cf-text)] mt-2 break-words">{exercise.description}</p>
    </div>
  );
}