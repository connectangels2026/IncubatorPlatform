# Graph Report - Incubator-WebApp  (2026-12-08)

## Corpus Check
- 468 files · ~422,742 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 100 file(s) not represented in the graph (top: .ttf 54, .csv 39, (none) 3)

## Summary
- 3912 nodes · 7304 edges · 242 communities (170 shown, 72 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 37 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5996ac9e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- documents/[id]/route.ts
- StartupDashboard.tsx
- useAuth
- services/apiClient.ts
- gray
- test_sync_brand_to_tokens.py
- TailwindConfigGenerator
- taskService.ts
- mentorship-sessions/[id]/route.ts
- Tailwind CSS Utility Reference
- UI/UX Pro Max - Design Intelligence
- Brand Guidelines v1.0
- Design
- logo/generate.py
- slide_search_core.py
- Canvas Design System
- Page: Pre-Incubator Form (`/programs/preincubator`)
- legal/route.ts
- spacing
- Form & Input Components
- Tailwind CSS Responsive Design
- DesignSystemGenerator
- StartupService
- Typography Specifications
- TestTailwindConfigGenerator
- html-token-validator.py
- shadcn/ui Accessibility Patterns
- incubator/applications/page.tsx
- Logo Usage Rules
- Component Specifications
- MentorPortal.tsx
- object
- startupService.ts
- Asset Approval Checklist
- Logo AI Prompt Engineering
- UI Styling Skill
- handleApiError
- Color Palette Management
- CIP Deliverable Guide
- States and Variants
- Workflow
- Design System
- ProtectedRoute
- Tailwind CSS Customization
- package.json
- icon/generate.py
- generate-slide.py
- session.ts
- compilerOptions
- Routing by Task Type
- fetch-background.py
- MentorApplicationContent
- react
- Asset Organization Guide
- Primary Color Meanings
- Core Logo Types
- color
- Brand Consistency Checklist
- CIP Mockup Prompt Engineering
- Color Semantics
- startups/StartupDetailModal.tsx
- startup-reviews/[id]/route.ts
- Design Principles
- Design Principles
- fontSize
- dependencies
- extract-colors.cjs
- CIP Design Reference
- Icon Design Reference
- Copywriting Formulas
- cip/core.py
- Copywriting Formulas
- verify_latest.js
- Banner Design - Multi-Format Creative Banner System
- Messaging Framework
- Brand Voice Framework
- sync-brand-to-tokens.cjs
- validate-asset.cjs
- Layout Patterns
- Tailwind Integration
- Layout Patterns
- 📋 Trello Card Format - Work Completed
- update.md
- Logo Design Reference
- CollaboratorService
- Token Architecture
- design-tokens-starter.json
- .createNotification
- evaluations/[id]/route.ts
- Primitive Tokens
- embed-tokens.cjs
- validate-tokens.cjs
- card
- Core Visual Elements
- inject-brand-context.cjs
- Brand
- CIP Design Style Guide
- duration
- programs/incubator/page.tsx
- Slide Strategies
- Component Tokens
- generate-tokens.cjs
- button
- Slide Strategies
- json
- TestShadcnInstaller
- startup-dashboard/types.ts
- check_users.js
- BM25
- legal/page.tsx
- ShadcnInstaller
- Email Verification → Role Selection Flow - Implementation
- StartupProfileManager.tsx
- input
- radius
- ARBA Accelerator
- mous/route.ts
- competitiveAnalysisService.ts
- Event
- Slides Reference
- HTML Slide Template
- choose-role/route.ts
- HTML Slide Template
- Slides
- Complete Role Selection Flow - Final Implementation
- ✅ Changes Made
- checked-components/page.tsx
- sm
- devDependencies
- incubator-renewal-reminder/route.ts
- BM25
- next.config.mjs
- analyze_ui_db.js
- Brand Guidelines Template
- $type
- radius
- lg
- TestGeneratedConfigIsValidJs
- AUTHENTICATION FLOW - COMPLETE AUDIT & FIXES
- design_system.py
- ref_fs
- padding-y
- xl
- ✅ Authentication-Based Navigation Guard
- none
- Database Configuration
- scripts
- destructive
- destructive-foreground
- muted
- primary-foreground
- ring
- secondary-foreground
- scripts/core.py
- test_tasks.mjs
- AGENTS.md
- slides-create.md
- create.md
- test-roles-and-security.mjs
- notificationService.ts
- @supabase/supabase-js
- CompetitiveAnalysisTab.tsx
- StartupList.tsx
- incubator/profile/route.ts
- mentor/dashboard/route.ts
- [id]/surveys/route.ts
- logo/search.py
- mentorship-sessions/reminders/route.ts
- availability/route.ts
- render-html.py
- startup/mous/route.ts
- read/route.ts
- competitive-analysis/route.ts
- mentor-slots/route.ts
- postcss.config.mjs
- admin/index.ts
- co_incubations/models/index.ts
- co_incubations/routes/index.ts
- collaborators/routes/index.ts
- events/routes/index.ts
- notifications/index.ts
- payments/index.ts
- reports/index.ts
- database.ts
- 🚨 CRITICAL: Tenant Isolation Bug Fix
- ✅ Email Verification Fix - Test Summary
- 16
- 1
- 3
- 8
- utils.ts
- next
- lucide-react
- verifyAuth
- csv/route.ts
- validation.ts
- vercel.json
- SimpleLayout.tsx

## God Nodes (most connected - your core abstractions)
1. `verifyAuth()` - 287 edges
2. `next` - 188 edges
3. `handleApiError()` - 188 edges
4. `requireOrg()` - 161 edges
5. `react` - 129 edges
6. `supabaseAdmin` - 110 edges
7. `lucide-react` - 105 edges
8. `useAuth()` - 61 edges
9. `TailwindConfigGenerator` - 60 edges
10. `TestTailwindConfigGenerator` - 41 edges

## Surprising Connections (you probably didn't know these)
- `🔍 Root Cause Analysis` --references--> `StartupsPage()`  [INFERRED]
  MULTI_TENANT_ISOLATION_FIX.md → src/frontend/components/startups/StartupsPage.tsx
- `Tenant Isolation Enforced at Multiple Layers` --references--> `requireOrg()`  [INFERRED]
  MULTI_TENANT_ISOLATION_FIX.md → src/backend/middleware/tenant.ts
- `Base Color Presets` --references--> `init()`  [INFERRED]
  .agents/skills/ui-styling/references/shadcn-theming.md → src/app/mentor/application-form/page.tsx
- `Style Variants` --references--> `init()`  [INFERRED]
  .agents/skills/ui-styling/references/shadcn-theming.md → src/app/mentor/application-form/page.tsx
- `Dropdown/Menu Navigation` --references--> `Tab`  [INFERRED]
  .agents/skills/ui-styling/references/shadcn-accessibility.md → src/frontend/components/ui/Tabs.tsx

## Import Cycles
- None detected.

## Communities (242 total, 72 thin omitted)

### Community 0 - "documents/[id]/route.ts"
Cohesion: 0.27
Nodes (13): DELETE(), GET(), isValidUUID(), PUT(), resolveOrg(), RouteContext, ALLOWED_EXTENSIONS, calculateExpiryInfo() (+5 more)

### Community 1 - "StartupDashboard.tsx"
Cohesion: 0.08
Nodes (28): swr, StartupPreviewContent(), StartupPreviewPage(), StartupDashboardContent(), StartupDashboardPage(), ActivityLogTab(), ActivityLogTabProps, StartupActivityRecord (+20 more)

### Community 2 - "useAuth"
Cohesion: 0.04
Nodes (65): ApplyPage(), Incubator, MOCK_INCUBATORS, ChooseRolePage(), faqs, IncubatorPlansPage(), Plan, plans (+57 more)

### Community 3 - "services/apiClient.ts"
Cohesion: 0.06
Nodes (35): StartupsDirectoryRoute(), formatDate(), parsePolicyContent(), PublishedPoliciesView(), PublishedPolicy, getDomainOnly(), MergedMember, OverviewTab() (+27 more)

### Community 4 - "gray"
Cohesion: 0.05
Nodes (53): $type, $value, $type, $value, $type, $value, $type, $value (+45 more)

### Community 5 - "test_sync_brand_to_tokens.py"
Cohesion: 0.08
Nodes (19): _run(), test_creates_default_output_directory_when_missing(), test_dark_base_color_does_not_collapse_shades_to_black(), test_force_allows_sync_with_existing_css_token_source(), test_ignores_commented_root_custom_properties(), test_ignores_custom_properties_outside_root(), test_ignores_external_css_imports(), test_refuses_css_custom_property_source_without_force() (+11 more)

### Community 7 - "taskService.ts"
Cohesion: 0.08
Nodes (30): GET(), isValidUUID(), resolveOrg(), RouteParams, DELETE(), GET(), isValidUUID(), PUT() (+22 more)

### Community 8 - "mentorship-sessions/[id]/route.ts"
Cohesion: 0.08
Nodes (39): isValidUUID(), Params, PUT(), resolveOrg(), isValidUUID(), Params, POST(), resolveOrg() (+31 more)

### Community 9 - "Tailwind CSS Utility Reference"
Cohesion: 0.05
Nodes (43): Arbitrary Values, Aspect Ratio, Background Colors, Border Color, Border Radius, Border Style, Border Width, Borders (+35 more)

### Community 10 - "UI/UX Pro Max - Design Intelligence"
Cohesion: 0.05
Nodes (42): 1. Accessibility (CRITICAL), 2. Touch & Interaction (CRITICAL), 3. Performance (HIGH), 4. Layout & Responsive (HIGH), 5. Typography & Color (MEDIUM), 6. Animation (MEDIUM), 7. Style Selection (MEDIUM), 8. Charts & Data (LOW) (+34 more)

### Community 11 - "Brand Guidelines v1.0"
Cohesion: 0.05
Nodes (37): 1. Color Palette, 2. Typography, 3. Logo Usage, 4. Voice & Tone, 5. Imagery Guidelines, 6. Design Components, Accessibility, AI Image Generation (+29 more)

### Community 12 - "Design"
Cohesion: 0.05
Nodes (36): Banner Design (Built-in), Banner: Design Rules, Banner: Quick Size Reference, Banner: Top Art Styles, Banner: Workflow, CIP Design (Built-in), CIP: Generate Brief, CIP: Generate Mockups (+28 more)

### Community 13 - "logo/generate.py"
Cohesion: 0.10
Nodes (20): _atlas_prediction_data(), _download_atlas_image(), _download_image(), _download_muapi_image(), enhance_prompt(), generate_batch(), generate_logo(), _generate_with_atlas() (+12 more)

### Community 14 - "slide_search_core.py"
Cohesion: 0.11
Nodes (16): format_context(), format_result(), main(), calculate_pattern_break(), detect_domain(), get_background_config(), get_color_for_emotion(), get_layout_for_goal() (+8 more)

### Community 15 - "Canvas Design System"
Cohesion: 0.06
Nodes (35): 1. Visual Communication First, 2. Minimal Text Integration, 3. Expert Craftsmanship, 4. Systematic Patterns, Analog Meditation, Approach, Canvas Boundaries, Canvas Design System (+27 more)

### Community 16 - "Page: Pre-Incubator Form (`/programs/preincubator`)"
Cohesion: 0.06
Nodes (34): Admin / Dashboard Page, ARBA Accelerator Platform - Complete UI & Field Reference, File Structure, File Uploads, Incubator Success, Key Technical Notes, Page: Home (`/`), Page: Incubator Form (`/programs/incubator`) (+26 more)

### Community 17 - "legal/route.ts"
Cohesion: 0.42
Nodes (9): DELETE(), dynamic, extractLegalBucketPath(), GET(), notifyPolicyPublished(), PATCH(), POST(), resolveSessionIncubatorId() (+1 more)

### Community 18 - "spacing"
Cohesion: 0.09
Nodes (22): $type, $value, $type, $value, $type, $value, $type, $value (+14 more)

### Community 19 - "Form & Input Components"
Cohesion: 0.06
Nodes (32): Accordion, Alert, Alert Dialog, Avatar, Badge, Button, Card, Checkbox (+24 more)

### Community 20 - "Tailwind CSS Responsive Design"
Cohesion: 0.06
Nodes (32): 1. Mobile-First Design, 2. Consistent Breakpoint Usage, 3. Test at Breakpoint Boundaries, 4. Use Container for Content Width, 5. Progressive Enhancement, 6. Avoid Too Many Breakpoints, Best Practices, Breakpoint System (+24 more)

### Community 22 - "StartupService"
Cohesion: 0.07
Nodes (32): 1. Enhanced API Client (`src/services/apiClient.ts`), 2. Updated AuthContext (`src/frontend/context/AuthContext.tsx`), 3. Fixed StartupsPage (`src/frontend/components/startups/StartupsPage.tsx`), API Request Flow, Attack Prevention, 📊 Data Flow After Fix, 🚀 Deployment Checklist, 📋 Files Modified (+24 more)

### Community 23 - "Typography Specifications"
Cohesion: 0.06
Nodes (30): Accessibility, Base System, Best Practices, Clean & Modern, Common Font Pairings, Contrast Requirements, CSS Implementation, Editorial (+22 more)

### Community 25 - "html-token-validator.py"
Cohesion: 0.10
Nodes (12): get_context(), is_allowed_exception(), is_allowed_rgba(), is_inside_block(), load_css_variables(), main(), print_result(), print_summary() (+4 more)

### Community 26 - "shadcn/ui Accessibility Patterns"
Cohesion: 0.07
Nodes (29): Accordion, Alert, ARIA Labels, Checkbox and Radio, Color Contrast, Command Palette Navigation, Component-Specific Patterns, Dialog/Modal Navigation (+21 more)

### Community 27 - "incubator/applications/page.tsx"
Cohesion: 0.10
Nodes (24): ApplicationItem, ApplicationsPage(), INITIAL_APPLICATIONS, LEGACY_MOCK_APPLICATIONS, ScoreBadge(), StatusBadge(), TypeBadge(), MentorExpertise (+16 more)

### Community 29 - "Logo Usage Rules"
Cohesion: 0.07
Nodes (28): Absolute Don'ts, Approved Backgrounds, Before Using Logo, Clear Space, Co-branding, Color Rules, Color Usage, Color Variants (+20 more)

### Community 30 - "Component Specifications"
Cohesion: 0.07
Nodes (28): Alert, Anatomy, Anatomy, Anatomy, Anatomy, Anatomy, Badge, Button (+20 more)

### Community 31 - "MentorPortal.tsx"
Cohesion: 0.14
Nodes (21): MentorAvailabilityPage(), MentorDashboardPage(), MentorFeedbackPage(), MentorProfilePage(), MentorSessionsPage(), MentorStartupsPage(), NavItem, AvailabilityView() (+13 more)

### Community 33 - "startupService.ts"
Cohesion: 0.23
Nodes (11): dynamic, GET(), isUuid(), PATCH(), POST(), resolveSessionStartupId(), FOUNDER_MUTABLE_FIELDS, INCUBATOR_MUTABLE_FIELDS (+3 more)

### Community 34 - "Asset Approval Checklist"
Cohesion: 0.08
Nodes (25): Accessibility, Archival, Asset Approval Checklist, Automation Support, Color Compliance, Common Issues & Fixes, Content Accessibility, Content Quality (+17 more)

### Community 35 - "Logo AI Prompt Engineering"
Cohesion: 0.08
Nodes (25): Common Pitfalls, Core Prompt Structure, Detailed Brief, Eco/Sustainable, Effective Keywords by Style, Fashion Brand, Healthcare, Industry-Specific Prompts (+17 more)

### Community 36 - "UI Styling Skill"
Cohesion: 0.08
Nodes (25): Accessibility Patterns, Alternative: Tailwind-Only Setup, Best Practices, Common Patterns, Component Layer: shadcn/ui, Component Library Guide, Component + Styling Setup, Core Stack (+17 more)

### Community 37 - "handleApiError"
Cohesion: 0.05
Nodes (87): POST(), PUT(), POST(), POST(), POST(), PUT(), GET(), isValidUUID() (+79 more)

### Community 38 - "Color Palette Management"
Cohesion: 0.08
Nodes (24): Accessibility Requirements, Brand Compliance Validation, Checking Contrast, Color Documentation Format, Color Extraction, Color Palette Examples, Color Palette Management, Color System Structure (+16 more)

### Community 39 - "CIP Deliverable Guide"
Cohesion: 0.08
Nodes (24): Apparel, Business Card, Car/Sedan, CIP Deliverable Guide, Core Identity, Digital Assets, Email Signature, Envelope (+16 more)

### Community 40 - "States and Variants"
Cohesion: 0.08
Nodes (24): Accessibility, Accessibility Requirements, ARIA States, Color Contrast, Color Variants, Disabled States, Error Messages, Error States (+16 more)

### Community 41 - "Workflow"
Cohesion: 0.08
Nodes (23): Art Direction Styles (Reuse from Banner), Color & Contrast, Design Best Practices, HTML Design Rules, HTML Template Structure, Option A: Chrome Headless CLI (Recommended — zero dependencies), Option B: Browser automation provided by the runtime, Option C: Playwright script (+15 more)

### Community 42 - "Design System"
Cohesion: 0.08
Nodes (23): Best Practices, Chart.js Integration, Command, Component Spec Pattern, Contextual Decision Flow, Decision System CSVs, Design System, Integration (+15 more)

### Community 43 - "ProtectedRoute"
Cohesion: 0.09
Nodes (30): ErrorBoundary(), CoIncubationRecord, CoIncubationsPage(), PartnerGroup, Collaborator, CollaboratorsPage(), defaultCollaborators, defaultEvents (+22 more)

### Community 44 - "Tailwind CSS Customization"
Cohesion: 0.09
Nodes (22): @apply Directive, Best Practices, Color Customization, Complete Tailwind Config, Configuration Examples, Content Configuration, Custom Color Palette, Custom Font Sizes (+14 more)

### Community 45 - "package.json"
Cohesion: 0.10
Nodes (19): name, private, version, @base-ui/react, class-variance-authority, eslint, eslint-config-next, framer-motion (+11 more)

### Community 46 - "icon/generate.py"
Cohesion: 0.16
Nodes (8): apply_color(), apply_viewbox_size(), extract_svgs(), generate_batch(), generate_icon(), generate_sizes(), load_env(), main()

### Community 47 - "generate-slide.py"
Cohesion: 0.12
Nodes (11): _e(), generate_chart_slide(), generate_cta_slide(), generate_deck(), generate_metrics_slide(), generate_problem_slide(), generate_solution_slide(), generate_testimonial_slide() (+3 more)

### Community 48 - "session.ts"
Cohesion: 0.10
Nodes (30): @upstash/redis, POST(), POST(), POST(), POST(), validateEmail(), validateFounderName(), validatePassword() (+22 more)

### Community 49 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+12 more)

### Community 50 - "Routing by Task Type"
Cohesion: 0.10
Nodes (19): Banner Design Tasks, Brand Identity Tasks, Component Creation, Corporate Identity Program Tasks, Design Routing Guide, Design System Migration, Icon Design Tasks, Implementation Tasks (+11 more)

### Community 51 - "fetch-background.py"
Cohesion: 0.15
Nodes (9): generate_css_for_background(), get_background_image(), get_curated_images(), get_overlay_css(), get_pexels_search_url(), load_backgrounds_config(), load_brand_colors(), main() (+1 more)

### Community 52 - "MentorApplicationContent"
Cohesion: 0.07
Nodes (30): Base Color Presets, Best Practices, Color Customization, Color Format, Component Customization, CSS Variable System, Customize Styles, Customize Variants (+22 more)

### Community 53 - "react"
Cohesion: 0.06
Nodes (41): @hookform/resolvers, jspdf-autotable, react, react-hook-form, AuditEvent, INITIAL_EVENTS, ApplicationRecord, SuperAdminApplicationsPage() (+33 more)

### Community 54 - "Asset Organization Guide"
Cohesion: 0.11
Nodes (18): Asset Entry (manifest.json), Asset Organization Guide, By Campaign, By Status, By Type, Cleanup Workflow, Components, Directory Structure (+10 more)

### Community 55 - "Primary Color Meanings"
Cohesion: 0.11
Nodes (18): Accessibility Considerations, Analogous, Black, Blue, Color Combinations by Industry, Color Harmony Types, Complementary, Green (+10 more)

### Community 56 - "Core Logo Types"
Cohesion: 0.11
Nodes (18): 1. Wordmark (Logotype), 2. Lettermark (Monogram), 3. Pictorial Mark (Brand Mark), 4. Abstract Mark, 5. Mascot, 6. Emblem, 7. Combination Mark, Aesthetic Styles (+10 more)

### Community 57 - "color"
Cohesion: 0.11
Nodes (19): $type, $value, background, foreground, muted-foreground, primary, primary-hover, secondary (+11 more)

### Community 58 - "Brand Consistency Checklist"
Cohesion: 0.11
Nodes (17): Audit Frequency, Brand Consistency Checklist, Channel Audit, Collateral, Colors, Common Issues, Email, Imagery (+9 more)

### Community 59 - "CIP Mockup Prompt Engineering"
Cohesion: 0.11
Nodes (17): Apparel (Polo/T-Shirt), Base Prompt Structure, Business Card, CIP Mockup Prompt Engineering, Context Modifiers, Corporate Minimal, Deliverable-Specific Modifiers, Letterhead (+9 more)

### Community 60 - "Color Semantics"
Cohesion: 0.11
Nodes (17): Accent, Applying Semantic Tokens, Background & Foreground, Border & Ring, Color Semantics, Dark Mode Overrides, Destructive, Interactive States (+9 more)

### Community 61 - "startups/StartupDetailModal.tsx"
Cohesion: 0.07
Nodes (32): AllocateInvestorModalProps, ActivityTabSection(), ActivityTabSectionProps, BasicInfoProps, CoIncubationSectionProps, FinancialInfoProps, formatDate(), formatMoney() (+24 more)

### Community 62 - "startup-reviews/[id]/route.ts"
Cohesion: 0.22
Nodes (15): DELETE(), GET(), isValidUUID(), Params, PUT(), resolveOrg(), isValidUUID(), Params (+7 more)

### Community 63 - "Design Principles"
Cohesion: 0.12
Nodes (15): 22 Art Direction Styles, Banner Sizes & Art Direction Styles Reference, Complete Banner Sizes, CTA Rules, Design Principles, Pinterest Research Queries, Print, Print Specs (+7 more)

### Community 64 - "Design Principles"
Cohesion: 0.12
Nodes (15): 22 Art Direction Styles, Banner Sizes & Art Direction Styles Reference, Complete Banner Sizes, CTA Rules, Design Principles, Pinterest Research Queries, Print, Print Specs (+7 more)

### Community 65 - "fontSize"
Cohesion: 0.12
Nodes (16): $type, $value, $type, $value, $type, $value, $type, $value (+8 more)

### Community 66 - "dependencies"
Cohesion: 0.09
Nodes (23): dependencies, axios, @base-ui/react, class-variance-authority, clsx, framer-motion, @hookform/resolvers, jspdf (+15 more)

### Community 67 - "extract-colors.cjs"
Cohesion: 0.22
Nodes (11): calculateCompliance(), colorDistance(), displayPalette(), extractHexColors(), findNearestBrandColor(), fs, generateImageMagickCommand(), hexToRgb() (+3 more)

### Community 68 - "CIP Design Reference"
Cohesion: 0.13
Nodes (14): CIP Brief (Start Here), CIP Design Reference, Commands, Deliverable Categories, Design Styles, Detailed References, Generate Mockups, HTML Presentation Features (+6 more)

### Community 69 - "Icon Design Reference"
Cohesion: 0.13
Nodes (14): Available Styles, CLI Options, Commands, Generate Batch Variations, Generate Multiple Sizes, Generate Single Icon, Icon Categories, Icon Design Reference (+6 more)

### Community 70 - "Copywriting Formulas"
Cohesion: 0.13
Nodes (14): AIDA (Attention-Interest-Desire-Action), Before-After-Bridge, Contrast Patterns, Copywriting Formulas, Core Formulas, Cost of Inaction, FAB (Features-Advantages-Benefits), Formula-to-Slide Mapping (+6 more)

### Community 71 - "cip/core.py"
Cohesion: 0.08
Nodes (12): detect_domain(), get_cip_brief(), _load_csv(), search(), search_all(), _search_csv(), BM25, detect_domain() (+4 more)

### Community 72 - "Copywriting Formulas"
Cohesion: 0.13
Nodes (14): AIDA (Attention-Interest-Desire-Action), Before-After-Bridge, Contrast Patterns, Copywriting Formulas, Core Formulas, Cost of Inaction, FAB (Features-Advantages-Benefits), Formula-to-Slide Mapping (+6 more)

### Community 73 - "verify_latest.js"
Cohesion: 0.29
Nodes (5): { createClient }, env, envFile, fs, supabase

### Community 74 - "Banner Design - Multi-Format Creative Banner System"
Cohesion: 0.14
Nodes (13): Art Direction Styles (Top 10), Available Resources, Banner Design - Multi-Format Creative Banner System, Banner Size Quick Reference, Design Rules, Security, Step 1: Gather Requirements (AskUserQuestion), Step 2: Research & Art Direction (+5 more)

### Community 75 - "Messaging Framework"
Cohesion: 0.14
Nodes (13): Core Statements, Elevator Pitches, Framework Structure, Message Architecture, Message by Audience, Message Testing, Messaging Framework, Mission Statement (+5 more)

### Community 76 - "Brand Voice Framework"
Cohesion: 0.14
Nodes (13): Brand Voice Framework, Character Spectrum, Emotion Spectrum, Language Spectrum, Step 1: Define Personality Traits, Step 2: Create Voice Chart, Step 3: Context Adaptation, Tone Spectrum (+5 more)

### Community 77 - "sync-brand-to-tokens.cjs"
Cohesion: 0.20
Nodes (12): adjustBrightness(), CSS_TOKEN_SOURCES, { execFileSync }, extractColorsFromMarkdown(), findExistingTokenSources(), fs, GENERATE_TOKENS_SCRIPT, generateColorScale() (+4 more)

### Community 78 - "validate-asset.cjs"
Cohesion: 0.25
Nodes (13): checkManifest(), formatBytes(), formatOutput(), fs, main(), parseFilename(), path, RULES (+5 more)

### Community 79 - "Layout Patterns"
Cohesion: 0.14
Nodes (13): Card Styles, Component Variants, CSS Structures, Feature Grid (3 columns), Layout Decision Flow, Layout Patterns, Layout Selection by Use Case, Metric Styles (+5 more)

### Community 80 - "Tailwind Integration"
Cohesion: 0.14
Nodes (13): Animation Tokens, Base Layer, Button Example, Component Classes, CSS Variables Setup, Dark Mode Toggle, HSL Format Benefits, shadcn/ui Alignment (+5 more)

### Community 81 - "Layout Patterns"
Cohesion: 0.14
Nodes (13): Card Styles, Component Variants, CSS Structures, Feature Grid (3 columns), Layout Decision Flow, Layout Patterns, Layout Selection by Use Case, Metric Styles (+5 more)

### Community 82 - "📋 Trello Card Format - Work Completed"
Cohesion: 0.05
Nodes (40): After, Attack Scenarios Prevented, Before, 📝 Bug Details, Card 1: Multi-Tenant Data Isolation - API Client Integration, Card 2: Organization Context Persistence, Card 3: Frontend Startup Loading - Organization Filter, Card 4: CRITICAL - Fix Fallback Data Bypass 🚨 (+32 more)

### Community 83 - "update.md"
Cohesion: 0.15
Nodes (12): Color Presets, Examples, Files Modified, Important, Overview, Skills Used, Step 1: Gather Brand Input, Step 2: Update Brand Guidelines (+4 more)

### Community 84 - "Logo Design Reference"
Cohesion: 0.15
Nodes (12): Available Styles, Color Psychology, Commands, Design Brief (Start Here), Detailed References, Generate Logo, Industry Defaults, Logo Design Reference (+4 more)

### Community 85 - "CollaboratorService"
Cohesion: 0.16
Nodes (10): POST(), GET(), PUT(), GET(), POST(), GET(), POST(), Collaborator (+2 more)

### Community 86 - "Token Architecture"
Cohesion: 0.15
Nodes (12): Categories, Dark Mode, File Organization, Layer 1: Primitive Tokens, Layer 2: Semantic Tokens, Layer 3: Component Tokens, Layer Overview, Migration from Flat Tokens (+4 more)

### Community 87 - "design-tokens-starter.json"
Cohesion: 0.15
Nodes (12): component, $type, $value, dark, semantic, $schema, $type, $value (+4 more)

### Community 88 - ".createNotification"
Cohesion: 0.10
Nodes (17): POST(), POST(), POST(), GET(), DELETE(), GET(), PUT(), PUT() (+9 more)

### Community 89 - "evaluations/[id]/route.ts"
Cohesion: 0.60
Nodes (5): isValidUUID(), Params, PUT(), resolveEvaluatorId(), resolveOrg()

### Community 90 - "Primitive Tokens"
Cohesion: 0.17
Nodes (11): Border Radius, Color Scales, Gray Scale, Motion / Duration, Primary Colors (Blue), Primitive Tokens, Shadows, Spacing Scale (+3 more)

### Community 91 - "embed-tokens.cjs"
Cohesion: 0.18
Nodes (8): args, fs, minimal, MINIMAL_TOKENS, path, projectRoot, tokensPath, wrapStyle

### Community 92 - "validate-tokens.cjs"
Cohesion: 0.22
Nodes (11): extensions, formatReport(), fs, getFiles(), main(), parseArgs(), path, patterns (+3 more)

### Community 93 - "card"
Cohesion: 0.20
Nodes (12): $type, $value, bg, bg, padding, shadow, card, bg (+4 more)

### Community 95 - "Core Visual Elements"
Cohesion: 0.18
Nodes (10): Color Palette, Colors, Core Visual Elements, Logo, Logo, Quick Checks, Typography, Typography (+2 more)

### Community 96 - "inject-brand-context.cjs"
Cohesion: 0.31
Nodes (10): extractColorsFromTable(), extractCoreAttributes(), extractHexColors(), extractImageStyle(), extractTypography(), extractVoice(), fs, generatePromptAddition() (+2 more)

### Community 97 - "Brand"
Cohesion: 0.18
Nodes (10): Brand, Brand Sync Workflow, Quick Start, References, Routing, Script Paths, Scripts, Subcommands (+2 more)

### Community 98 - "CIP Design Style Guide"
Cohesion: 0.18
Nodes (10): Bold Dynamic, CIP Design Style Guide, Classic Traditional, Color Psychology, Corporate Minimal, Fresh Modern, Luxury Premium, Modern Tech (+2 more)

### Community 99 - "duration"
Cohesion: 0.20
Nodes (10): fast, normal, slow, $type, $value, $type, $value, duration (+2 more)

### Community 100 - "programs/incubator/page.tsx"
Cohesion: 0.22
Nodes (20): FormCheckboxGroup(), FormData, FormInput(), FormRadioGroup(), FormSelect(), FormStep, FormTextarea(), INCUBATOR_STEPS (+12 more)

### Community 101 - "Slide Strategies"
Cohesion: 0.20
Nodes (9): Common Structures, Duarte Sparkline Pattern, Matching Strategy to Context, Product Demo (6 slides), Sales Pitch (9 slides), Search Commands, Slide Strategies, Strategy Selection (+1 more)

### Community 102 - "Component Tokens"
Cohesion: 0.20
Nodes (9): Alert Tokens, Badge Tokens, Button Tokens, Card Tokens, Component Tokens, Dialog/Modal Tokens, Input Tokens, Table Tokens (+1 more)

### Community 103 - "generate-tokens.cjs"
Cohesion: 0.36
Nodes (9): flattenTokens(), fs, generateCSS(), generateTailwind(), main(), parseArgs(), path, resolveReference() (+1 more)

### Community 104 - "button"
Cohesion: 0.20
Nodes (10): fg, font-size, hover-bg, button, $type, $value, $type, $value (+2 more)

### Community 105 - "Slide Strategies"
Cohesion: 0.20
Nodes (9): Common Structures, Duarte Sparkline Pattern, Matching Strategy to Context, Product Demo (6 slides), Sales Pitch (9 slides), Search Commands, Slide Strategies, Strategy Selection (+1 more)

### Community 106 - "json"
Cohesion: 0.09
Nodes (13): build_cip_prompt(), check_logo_required(), generate_cip_set(), generate_with_nano_banana(), load_env(), load_logo_image(), main(), format_brief() (+5 more)

### Community 108 - "startup-dashboard/types.ts"
Cohesion: 0.16
Nodes (12): HeaderProps, StartupDashboardHeader(), ActivityLogItem, ApplicationSummary, CompetitiveAnalysisSource, CompetitorEntry, DashboardTab, DeckRevision (+4 more)

### Community 109 - "check_users.js"
Cohesion: 0.29
Nodes (5): { createClient }, env, envFile, fs, supabase

### Community 111 - "legal/page.tsx"
Cohesion: 0.08
Nodes (38): jspdf, dynamic, GET(), handleReminderCron(), isAuthorizedCron(), POST(), formatDate(), getStatusBadge() (+30 more)

### Community 113 - "Email Verification → Role Selection Flow - Implementation"
Cohesion: 0.05
Nodes (37): ✅ ACCEPTANCE CRITERIA - ALL MET, 📊 API Contract Summary, Backend Logic:, ✅ COMPLETE IMPLEMENTATION, 🔄 Complete User Flow, 🚀 Deployment Notes, Email Verification → Role Selection Flow - Implementation, Error Codes and Responses (+29 more)

### Community 114 - "StartupProfileManager.tsx"
Cohesion: 0.09
Nodes (34): axios, StartupDetailModal(), StartupDetailModalProps, cleanUrlOnBlur(), compressImageFile(), DocumentsSectionEdit(), DocumentsSectionEditProps, formatFileSize() (+26 more)

### Community 115 - "input"
Cohesion: 0.29
Nodes (8): padding-x, input, $type, $value, focus-ring, padding-x, $type, $value

### Community 116 - "radius"
Cohesion: 0.19
Nodes (14): $type, $value, $type, $value, $type, $value, primitive, radius (+6 more)

### Community 117 - "ARBA Accelerator"
Cohesion: 0.25
Nodes (7): ARBA Accelerator, Contact, Features, Getting Started, Project Structure, Tech Stack, What is this?

### Community 118 - "mous/route.ts"
Cohesion: 0.54
Nodes (7): dynamic, ensureBucket(), GET(), PATCH(), POST(), resolveSessionIncubatorId(), signMouUrl()

### Community 119 - "competitiveAnalysisService.ts"
Cohesion: 0.21
Nodes (15): buildSearchQueries(), buildStartupInputContext(), callGroqChat(), CompetitiveAnalysisService, decodeXmlEntities(), extractExecutedToolSources(), extractJsonObject(), fetchDuckDuckGoHtml() (+7 more)

### Community 120 - "Event"
Cohesion: 0.43
Nodes (3): Event, EventRegistration, EventService

### Community 121 - "Slides Reference"
Cohesion: 0.29
Nodes (6): Key Features, Knowledge Base, Slides Reference, Usage, When to Use, Workflow

### Community 122 - "HTML Slide Template"
Cohesion: 0.29
Nodes (6): Animation Classes, Background Images, Base Structure, Chart.js Integration, CSS Variables Reference, HTML Slide Template

### Community 123 - "choose-role/route.ts"
Cohesion: 0.50
Nodes (4): decodeJWT(), JwtPayload, POST(), VALID_ROLES

### Community 124 - "HTML Slide Template"
Cohesion: 0.29
Nodes (6): Animation Classes, Background Images, Base Structure, Chart.js Integration, CSS Variables Reference, HTML Slide Template

### Community 125 - "Slides"
Cohesion: 0.25
Nodes (6): References (Knowledge Base), Routing, Script Paths, Slides, Subcommands, When to Use

### Community 126 - "Complete Role Selection Flow - Final Implementation"
Cohesion: 0.08
Nodes (24): 🔐 Backend Endpoint: POST /api/v1/auth/choose-role, ✅ Build Status, ✅ Complete Feature Checklist, Complete Role Selection Flow - Final Implementation, 📋 Complete User Flow (Now Working), Database State, 🚀 Deployment Ready, Error Handling (+16 more)

### Community 127 - "✅ Changes Made"
Cohesion: 0.08
Nodes (24): 1. **Signup Endpoint** (`/src/app/api/v1/auth/signup/route.ts`), 2. **Choose Role Page** (`/src/app/auth/choose-role/page.tsx`), 3. **Select Role Endpoint** (`/src/app/api/v1/auth/select-role/route.ts`), 4. **Signup Page** (`/src/app/signup/page.tsx`), 5. **Startup Application Page** (`/src/app/startup/application/page.tsx`), 6. **Login Endpoint** (`/src/app/api/v1/auth/login/route.ts`), 7. **AuthContext** (`/src/frontend/context/AuthContext.tsx`), ✅ Build Status (+16 more)

### Community 128 - "checked-components/page.tsx"
Cohesion: 0.05
Nodes (55): DesignSystemPage(), BarChart(), BarChartItem, LineChart(), LineChartPoint, PieChart(), PieChartSlice, ResponsiveContainer() (+47 more)

### Community 129 - "sm"
Cohesion: 0.60
Nodes (5): sm, sm, sm, $type, $value

### Community 130 - "devDependencies"
Cohesion: 0.22
Nodes (9): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/node, @types/react, @types/react-dom (+1 more)

### Community 131 - "incubator-renewal-reminder/route.ts"
Cohesion: 0.53
Nodes (5): dynamic, GET(), POST(), runHandler(), sendRenewalEmail()

### Community 134 - "analyze_ui_db.js"
Cohesion: 0.17
Nodes (11): allUiFiles, dbCols, fs, getAllFiles(), match, missing, path, referencedFields (+3 more)

### Community 136 - "Brand Guidelines Template"
Cohesion: 0.40
Nodes (4): Brand Guidelines Template, Document Structure, Extractable Fields, Usage

### Community 137 - "$type"
Cohesion: 0.60
Nodes (5): $type, $value, border, border, border

### Community 138 - "radius"
Cohesion: 0.60
Nodes (5): radius, radius, radius, $type, $value

### Community 139 - "lg"
Cohesion: 0.60
Nodes (5): lg, $type, $value, lg, lg

### Community 141 - "AUTHENTICATION FLOW - COMPLETE AUDIT & FIXES"
Cohesion: 0.08
Nodes (23): **1. Signup Endpoint** (`/src/app/api/v1/auth/signup/route.ts`), **2. Login Endpoint** (`/src/app/api/v1/auth/login/route.ts`), **3. Login Frontend** (`/src/app/login/page.tsx`), **4. AuthContext** (`/src/frontend/context/AuthContext.tsx`), AUTHENTICATION FLOW - COMPLETE AUDIT & FIXES, ✅ BUILD STATUS, 🔄 COMPLETE AUTH FLOW (NOW WORKING), 🛠️ HOW TO TEST (+15 more)

### Community 142 - "design_system.py"
Cohesion: 0.16
Nodes (4): format_ascii_box(), format_markdown(), generate_design_system(), format_output()

### Community 143 - "ref_fs"
Cohesion: 0.12
Nodes (11): supabase, { createClient }, env, envFile, fs, supabase, fs, match (+3 more)

### Community 144 - "padding-y"
Cohesion: 0.67
Nodes (4): padding-y, padding-y, $type, $value

### Community 145 - "xl"
Cohesion: 0.67
Nodes (4): xl, xl, $type, $value

### Community 146 - "✅ Authentication-Based Navigation Guard"
Cohesion: 0.10
Nodes (20): 1. **Home Page (`src/app/page.tsx`)**, 2. **Login Page (`src/app/login/page.tsx`)**, 3. **Signup Page (`src/app/signup/page.tsx`)**, ✅ Authentication-Based Navigation Guard, Browser DevTools Verification, Changes Made, Check after logout, Check localStorage (when logged in) (+12 more)

### Community 147 - "none"
Cohesion: 0.67
Nodes (4): $type, $value, none, none

### Community 148 - "Database Configuration"
Cohesion: 0.50
Nodes (3): Connection Details, Database Configuration, Environment Variables

### Community 150 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, start

### Community 151 - "destructive"
Cohesion: 0.67
Nodes (3): destructive, $type, $value

### Community 152 - "destructive-foreground"
Cohesion: 0.67
Nodes (3): destructive-foreground, $type, $value

### Community 153 - "muted"
Cohesion: 0.67
Nodes (3): muted, $type, $value

### Community 154 - "primary-foreground"
Cohesion: 0.67
Nodes (3): primary-foreground, $type, $value

### Community 155 - "ring"
Cohesion: 0.67
Nodes (3): ring, $type, $value

### Community 156 - "secondary-foreground"
Cohesion: 0.67
Nodes (3): secondary-foreground, $type, $value

### Community 157 - "scripts/core.py"
Cohesion: 0.13
Nodes (6): BM25, detect_domain(), _load_csv(), search(), _search_csv(), search_stack()

### Community 162 - "test-roles-and-security.mjs"
Cohesion: 0.29
Nodes (8): assignDashboard(), checkCanCreateOrg(), checkStartupDashboardAccess(), DEFAULT_SUPERADMIN_EMAILS, isValidMockOrRealToken(), renderLandingButtons(), run(), verifyStartupOwnership()

### Community 164 - "notificationService.ts"
Cohesion: 0.08
Nodes (31): GET(), isValidUUID(), normalizeStage(), PUT(), VALID_TRANSITIONS, GET(), isValidUUID(), POST() (+23 more)

### Community 165 - "@supabase/supabase-js"
Cohesion: 0.10
Nodes (9): @supabase/supabase-js, supabase, GET(), handleOAuthCallback(), POST(), config, runTests(), supabaseAdmin (+1 more)

### Community 166 - "CompetitiveAnalysisTab.tsx"
Cohesion: 0.31
Nodes (8): CompetitiveAnalysisTab(), CompetitiveAnalysisTabProps, formatDateTime(), getTypeBadgeClasses(), MANDATORY_STARTUP_FIELDS, MandatoryFieldSpec, PROGRESS_STEPS, renderMatrixStatusBadge()

### Community 167 - "StartupList.tsx"
Cohesion: 0.39
Nodes (7): StartupList(), StartupListProps, apiClient(), clearTokens(), ensureFreshToken(), getAccessToken(), setAccessToken()

### Community 168 - "incubator/profile/route.ts"
Cohesion: 0.50
Nodes (7): dynamic, ensureBucket(), GET(), PATCH(), POST(), resolveSessionIncubatorId(), signOnePagerUrl()

### Community 169 - "mentor/dashboard/route.ts"
Cohesion: 0.46
Nodes (7): calcSessionMinutes(), dynamic, GET(), isValidUUID(), normalizeStartup(), PATCH(), resolveUserAndMentor()

### Community 170 - "[id]/surveys/route.ts"
Cohesion: 0.50
Nodes (7): dynamic, GET(), isUuid(), PATCH(), POST(), resolveSessionIncubatorId(), verifyStartupAccess()

### Community 172 - "mentorship-sessions/reminders/route.ts"
Cohesion: 0.67
Nodes (5): GET(), handleReminders(), isValidUUID(), POST(), resolveOrg()

### Community 173 - "availability/route.ts"
Cohesion: 0.42
Nodes (8): GET(), getMentorAndSessionCount(), handleSetAvailability(), isValidUUID(), Params, POST(), PUT(), resolveOrg()

### Community 177 - "render-html.py"
Cohesion: 0.25
Nodes (4): generate_html(), get_deliverable_info(), get_image_base64(), main()

### Community 178 - "startup/mous/route.ts"
Cohesion: 0.53
Nodes (5): dynamic, GET(), isUuid(), resolveSessionStartupId(), signMouUrl()

### Community 179 - "read/route.ts"
Cohesion: 0.70
Nodes (4): isValidUUID(), Params, PUT(), resolveOrg()

### Community 180 - "competitive-analysis/route.ts"
Cohesion: 0.60
Nodes (4): dynamic, GET(), POST(), resolveAuthorizedStartup()

### Community 181 - "mentor-slots/route.ts"
Cohesion: 0.50
Nodes (4): addHour(), DAY_KEYS, dynamic, GET()

### Community 193 - "database.ts"
Cohesion: 0.18
Nodes (10): CompositeTypes, Constants, Database, DatabaseWithoutInternals, DefaultSchema, Enums, Json, Tables (+2 more)

### Community 194 - "🚨 CRITICAL: Tenant Isolation Bug Fix"
Cohesion: 0.10
Nodes (19): After Fix, Before Fix, 🚨 CRITICAL: Tenant Isolation Bug Fix, Database Check 🔍, Deployment Notes 📋, How to Verify the Fix ✅, Impact 📊, Key Changes (+11 more)

### Community 195 - "✅ Email Verification Fix - Test Summary"
Cohesion: 0.10
Nodes (19): After Clicking Verification Link:, All 15 Tests Passed ✅, Before Email Verification:, 📊 Database State After Fix, ✅ Deployment Ready, ✅ Email Verification Fix - Test Summary, 🔄 Email Verification Flow (NOW FIXED), FILE: `src/app/auth/verify-email/page.tsx` (+11 more)

### Community 197 - "16"
Cohesion: 0.67
Nodes (3): $type, $value, 16

### Community 198 - "1"
Cohesion: 0.67
Nodes (3): $type, $value, 1

### Community 199 - "3"
Cohesion: 0.67
Nodes (3): $type, $value, 3

### Community 200 - "8"
Cohesion: 0.67
Nodes (3): $type, $value, 8

### Community 206 - "next"
Cohesion: 0.04
Nodes (55): next, zod, dynamic, POST(), dynamic, GET(), POST(), GET() (+47 more)

### Community 208 - "lucide-react"
Cohesion: 0.13
Nodes (15): lucide-react, VerifyEmailContent(), VerifyEmailPage(), StartupDetailPage(), detectFileType(), FileViewerModal(), FileViewerModalProps, Breadcrumb (+7 more)

### Community 213 - "verifyAuth"
Cohesion: 0.06
Nodes (44): GET(), POST(), PUT(), GET(), isValidUUID(), POST(), resolveEvaluatorId(), resolveOrg() (+36 more)

### Community 214 - "csv/route.ts"
Cohesion: 0.60
Nodes (5): escapeCsvValue(), GET(), isValidUUID(), jsonToCsv(), resolveOrg()

## Knowledge Gaps
- **1537 isolated node(s):** `fs`, `path`, `fs`, `path`, `fs` (+1532 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 2008 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **72 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `documents/[id]/route.ts`, `StartupDashboard.tsx`, `useAuth`, `incubator-renewal-reminder/route.ts`, `taskService.ts`, `mentorship-sessions/[id]/route.ts`, `legal/route.ts`, `incubator/applications/page.tsx`, `MentorPortal.tsx`, `startupService.ts`, `notificationService.ts`, `handleApiError`, `@supabase/supabase-js`, `incubator/profile/route.ts`, `mentor/dashboard/route.ts`, `[id]/surveys/route.ts`, `ProtectedRoute`, `mentorship-sessions/reminders/route.ts`, `package.json`, `availability/route.ts`, `session.ts`, `startup/mous/route.ts`, `read/route.ts`, `competitive-analysis/route.ts`, `mentor-slots/route.ts`, `react`, `startups/StartupDetailModal.tsx`, `startup-reviews/[id]/route.ts`, `lucide-react`, `CollaboratorService`, `verifyAuth`, `csv/route.ts`, `.createNotification`, `evaluations/[id]/route.ts`, `validation.ts`, `programs/incubator/page.tsx`, `legal/page.tsx`, `mous/route.ts`, `SimpleLayout.tsx`, `choose-role/route.ts`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **What connects `fs`, `path`, `fs` to the rest of the system?**
  _1537 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `StartupDashboard.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07781649245063879 - nodes in this community are weakly interconnected._
- **Why does `@supabase/supabase-js` connect `@supabase/supabase-js` to `useAuth`, `verify_latest.js`, `check_users.js`, `package.json`, `next`, `ref_fs`, `session.ts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `useAuth` be split into smaller, more focused modules?**
  _Cohesion score 0.04115004492362983 - nodes in this community are weakly interconnected._
- **Why does `verifyAuth()` connect `verifyAuth` to `documents/[id]/route.ts`, `taskService.ts`, `mentorship-sessions/[id]/route.ts`, `legal/route.ts`, `startupService.ts`, `notificationService.ts`, `handleApiError`, `incubator/profile/route.ts`, `mentor/dashboard/route.ts`, `[id]/surveys/route.ts`, `mentorship-sessions/reminders/route.ts`, `availability/route.ts`, `startup/mous/route.ts`, `read/route.ts`, `competitive-analysis/route.ts`, `mentor-slots/route.ts`, `startup-reviews/[id]/route.ts`, `next`, `CollaboratorService`, `csv/route.ts`, `.createNotification`, `evaluations/[id]/route.ts`, `legal/page.tsx`, `mous/route.ts`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `services/apiClient.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06458635703918723 - nodes in this community are weakly interconnected._