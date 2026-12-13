import { RECIPES } from "@/lib/data/recipes";
import { foodImageFor } from "@/lib/data/food-images";

const CHAPTERS = ["Chicken & Rice", "Vegetarian Skillets", "Egg Creations"] as const;

export default function CookbookPage() {
  const recipes = RECIPES.filter((r) => r.id.startsWith("livezy-"));
  return (
    <main className="mx-auto max-w-4xl px-6 py-10 print:px-0 print:py-0">
      <style>{`
        @media print {
          body, .grain { background: white !important; }
          .grain::before { display: none !important; }
          .no-print { display: none !important; }
          .page-break { page-break-before: always; }
          article { break-inside: avoid; }
          h2, h3, h4 { break-after: avoid; page-break-after: avoid; }
        }
      `}</style>
      <header className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-500">RUCHI</p>
        <h1 className="mt-2 text-3xl font-bold">One-Pan Kitchen</h1>
        <p className="mt-1 text-lg font-medium text-neutral-700">Less mess. More flavour.</p>
        <p className="mt-2 text-neutral-600">
          Discover delicious everyday meals made with simple ingredients, minimal cookware and easy-to-follow cooking instructions.
        </p>
      </header>

      <nav className="mb-10 rounded-2xl border border-neutral-200 p-5">
        <h2 className="text-lg font-semibold">Contents</h2>
        {CHAPTERS.map((chapter) => {
          const items = recipes.filter((r) => r.chapter === chapter);
          return (
            <div key={chapter} className="mt-4">
              <h3 className="font-semibold">{chapter}</h3>
              <p className="text-sm text-neutral-500">{items.length} dishes</p>
              <ul className="mt-2 space-y-1 text-sm">
                {items.map((r) => (
                  <li key={r.id}>
                    <a href={`#${r.id}`} className="underline-offset-2 hover:underline">
                      {r.name}
                    </a>{" "}
                    <span className="text-neutral-500">· {r.timeMin} min</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      {CHAPTERS.map((chapter) => {
        const chapterRecipes = recipes.filter((r) => r.chapter === chapter);
        return (
        <section key={chapter} className="mb-12">
          {chapterRecipes.map((r, ri) => (
              <article key={r.id} id={r.id} className="page-break mb-10">
                {ri === 0 && (
                  <h2 className="mb-4 border-b border-neutral-200 pb-2 text-2xl font-bold">{chapter}</h2>
                )}
                {(() => {
                  const image = foodImageFor(r.id);
                  if (!image) return null;
                  // A plain eager <img>, not next/image: a lazy loader can leave
                  // the printed page blank because the file never loads.
                  return (
                    // eslint-disable-next-line @next/next/no-img-element -- must load before print
                    <img
                      src={image.src}
                      alt={image.alt}
                      width={image.width ?? 1184}
                      height={image.height ?? 880}
                      loading="eager"
                      decoding="sync"
                      className="mb-4 aspect-[4/3] w-full max-w-[380px] rounded-xl object-cover"
                    />
                  );
                })()}
                <h3 className="text-xl font-bold">{r.name}</h3>
                {r.teluguName && <p className="text-neutral-500">{r.teluguName}</p>}
                <p className="mt-2 text-neutral-700">{r.description}</p>
                <p className="mt-2 text-sm text-neutral-600">
                  Serves {r.servings} · Prep {r.prepMin ?? "—"} min · Cook {r.cookMin ?? "—"} min
                  {r.restMin ? ` · Rest ${r.restMin} min` : ""} · Total {r.timeMin} min · {r.difficulty}
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  {r.testStatus === "tested"
                    ? "Tested in the RUCHI kitchen."
                    : "Estimated recipe — not physically tested."}
                </p>
                {r.sourceUrl && (
                  <p className="mt-1 text-sm">
                    Source: <a href={r.sourceUrl} className="underline">{r.sourceUrl}</a>
                  </p>
                )}
                {r.sourceCreator && (
                  <p className="text-sm text-neutral-600">Recipe credit: {r.sourceCreator}</p>
                )}
                {r.adaptationNote && (
                  <p className="mt-2 text-sm italic text-neutral-600">
                    RUCHI adaptation for two: {r.adaptationNote}
                  </p>
                )}
                {r.ingredients && r.ingredients.length > 0 && (
                  <>
                    <h4 className="mt-4 font-semibold">Ingredients (2 servings)</h4>
                    <ul className="mt-2 list-disc pl-5 text-sm">
                      {r.ingredients.map((ri, i) => (
                        <li key={i}>
                          {ri.qty} {ri.unit} {ri.ingredientId.replace(/-/g, " ")}
                          {ri.optional ? " (optional)" : ""}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {r.steps && r.steps.length > 0 && (
                  <>
                    <h4 className="mt-4 font-semibold">Steps</h4>
                    <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
                      {r.steps.map((st) => (
                        <li key={st.id}>
                          <span className="font-medium">{st.title}</span>
                          {st.durationMin ? ` — ${st.durationMin} min` : ""}
                          {st.heat ? ` (${st.heat} heat)` : ""}
                          <div>{st.text}</div>
                          <div className="text-neutral-500">Look for: {st.lookFor}</div>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </article>
            ))}
        </section>
        );
      })}
    </main>
  );
}
