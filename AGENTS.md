<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- The OptiMile app lives in src/optimile and is a single client-state screen switcher (App.tsx) mounted at `/`; kept as imported from Figma Make to preserve behavior. Some files carry `@ts-nocheck` pending strict-mode cleanup.
