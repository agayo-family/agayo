-- Proposal for separate approval. Only applied to the disposable local fixture.
BEGIN;
CREATE TABLE IF NOT EXISTS public.seasonal_event_selection (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1)
);
INSERT INTO public.seasonal_event_selection(singleton) VALUES(true)
  ON CONFLICT (singleton) DO NOTHING;
COMMIT;
