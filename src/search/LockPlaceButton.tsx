type Props = {
  locked: boolean;
  onToggle: () => void;
};

export function LockPlaceButton({ locked, onToggle }: Props) {
  return (
    <button
      type="button"
      className={locked ? 'lock-place-btn is-on' : 'lock-place-btn'}
      data-testid="lock-place"
      data-locked={locked ? 'true' : 'false'}
      aria-pressed={locked}
      title="锁定地区（L）"
      onClick={onToggle}
    >
      {locked ? '🔒 锁定地区' : '锁定地区'}
    </button>
  );
}
