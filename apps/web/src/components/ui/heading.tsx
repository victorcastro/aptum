interface HeadingProps {
  title: string;
  description: string;
}

export function Heading({ title, description }: HeadingProps) {
  return (
    <div>
      <h2 className='text-2xl font-bold tracking-tight sm:text-3xl'>{title}</h2>
      <p className='text-muted-foreground text-sm'>{description}</p>
    </div>
  );
}
