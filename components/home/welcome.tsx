/** Accueil sans lecture en cours. */
export function Welcome({ name }: { name: string }) {
  return (
    <section className="mt-20 rounded-tile bg-accent p-6 text-accent-fg md:mt-24 md:p-10">
      <h1 className="text-6xl font-black md:text-8xl">Bonsoir {name} !</h1>
      <p className="mt-4 max-w-xl text-lg">
        Choisis une plateforme ou cherche un titre : on lance ton navigateur et on ouvre la bonne
        page.
      </p>
    </section>
  );
}
