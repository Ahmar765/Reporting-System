import type { ReactNode } from 'react';
import { Field } from './components';
import { inputPresentation } from '../shared/category-fields';
import type { Row } from './api';

export default function ConfiguredInput({ category, label, children, hint }: { category: Row; label: string; children: ReactNode; hint?: string }) {
  const presentation = inputPresentation(category, label);
  return presentation.visible ? <Field label={presentation.label} hint={hint}>{children}</Field> : null;
}
