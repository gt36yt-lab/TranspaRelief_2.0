type TranspaReliefLogoProps = {
  className?: string;
};

export function TranspaReliefLogo({ className }: TranspaReliefLogoProps) {
  return (
    <img
      aria-hidden="true"
      alt=""
      className={className}
      src="/transparelief-logo.png"
    />
  );
}
