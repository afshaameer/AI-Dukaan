-- ==========================================
-- AI DUKAAN: PHASE 1 DATABASE EXPANSION
-- ==========================================

-- 1. Extend the existing AI tools table
ALTER TABLE public.tools
ADD COLUMN IF NOT EXISTS slug TEXT,
ADD COLUMN IF NOT EXISTS developer TEXT,
ADD COLUMN IF NOT EXISTS external_id TEXT,
ADD COLUMN IF NOT EXISTS data_source TEXT,
ADD COLUMN IF NOT EXISTS research_notes TEXT,
ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS last_researched_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;

-- 2. Create AI Models / LLMs table
CREATE TABLE IF NOT EXISTS public.ai_models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name TEXT NOT NULL,
    developer TEXT NOT NULL,
    model_type TEXT,
    description TEXT,

    release_date DATE,
    context_window TEXT,

    modalities TEXT[] DEFAULT '{}',
    open_weights BOOLEAN DEFAULT FALSE,
    license TEXT,

    access_type TEXT,
    pricing_information TEXT,

    official_url TEXT,
    documentation_url TEXT,
    pricing_url TEXT,

    status TEXT DEFAULT 'draft',

    last_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Create research sources table
CREATE TABLE IF NOT EXISTS public.tool_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    tool_id UUID NOT NULL
        REFERENCES public.tools(id) ON DELETE CASCADE,

    source_name TEXT NOT NULL,
    source_type TEXT,
    source_url TEXT NOT NULL,

    notes TEXT,
    is_primary BOOLEAN DEFAULT FALSE,

    checked_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Enable Row Level Security
ALTER TABLE public.ai_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_sources ENABLE ROW LEVEL SECURITY;

-- 5. Public can view published AI models
DROP POLICY IF EXISTS "Public can view published models"
ON public.ai_models;

CREATE POLICY "Public can view published models"
ON public.ai_models
FOR SELECT
USING (status = 'published');

-- 6. Admins can manage AI models
DROP POLICY IF EXISTS "Admins can manage AI models"
ON public.ai_models;

CREATE POLICY "Admins can manage AI models"
ON public.ai_models
FOR ALL
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
);

-- 7. Research sources are publicly readable
DROP POLICY IF EXISTS "Public can view tool sources"
ON public.tool_sources;

CREATE POLICY "Public can view tool sources"
ON public.tool_sources
FOR SELECT
USING (true);

-- 8. Admins can manage research sources
DROP POLICY IF EXISTS "Admins can manage tool sources"
ON public.tool_sources;

CREATE POLICY "Admins can manage tool sources"
ON public.tool_sources
FOR ALL
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
);