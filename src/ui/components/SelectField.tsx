import { ChevronDown } from 'lucide-react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { Field } from './Field';
import { INPUT } from './input-class';

/** Lista wyboru w formularzu react-hook-form. */
export function SelectField({
  label,
  placeholder,
  hint,
  options,
  error,
  registration,
}: {
  readonly label: string;
  readonly placeholder: string;
  readonly hint?: string;
  readonly options: Readonly<Record<string, string>>;
  readonly error: string | undefined;
  readonly registration: UseFormRegisterReturn;
}) {
  return (
    <Field label={label} error={error} {...(hint !== undefined && { hint })}>
      {(props) => (
        <div className="relative">
          <select {...props} {...registration} className={`${INPUT} appearance-none pr-10`}>
            <option value="" disabled>
              {placeholder}
            </option>
            {Object.entries(options).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-neutral-500"
          />
        </div>
      )}
    </Field>
  );
}
