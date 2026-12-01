interface Props {
  checked: boolean;
  onChange: () => void;
}

export function Toggle({ checked, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`relative h-6 w-[42px] shrink-0 rounded-full border transition ${
        checked ? 'border-[#dcc8f5]/75 bg-[#c8a2e8]/55' : 'border-white/10 bg-white/12'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-[18px] w-[18px] rounded-full bg-white transition-transform ${
          checked ? 'translate-x-[18px]' : ''
        }`}
      />
    </button>
  );
}
