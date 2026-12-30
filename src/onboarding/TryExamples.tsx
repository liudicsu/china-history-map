import { getExamplesForMode, type EmptyStateMode, type TryExample } from './examples';
import './onboarding.css';

export interface TryExamplesProps {
  mode: EmptyStateMode;
  onSelectExample: (example: TryExample) => void;
  heading?: string;
  compact?: boolean;
  className?: string;
}

export function TryExamples({
  mode,
  onSelectExample,
  heading = '试试看',
  compact = false,
  className,
}: TryExamplesProps) {
  const examples = getExamplesForMode(mode);

  return (
    <section
      className={`try-examples${compact ? ' try-examples--compact' : ''}${className ? ` ${className}` : ''}`}
      data-testid={`empty-examples-${mode}`}
      aria-label={`${heading}示例链接`}
    >
      <div className="try-examples__head">
        <span className="try-examples__title">{heading}</span>
      </div>
      <ul className="try-examples__list">
        {examples.map((ex) => (
          <li key={ex.id}>
            <a
              href={ex.href}
              className="try-examples__link"
              data-testid={`try-example-${ex.id}`}
              title={ex.description}
              onClick={(event) => {
                event.preventDefault();
                onSelectExample(ex);
              }}
            >
              <span className="try-examples__badge">{ex.scenario}</span>
              <span className="try-examples__label">{ex.label}</span>
              {!compact ? <span className="try-examples__desc">{ex.description}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
