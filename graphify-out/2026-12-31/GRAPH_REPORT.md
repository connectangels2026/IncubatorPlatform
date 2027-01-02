# Graph Report - Incubator-webapp  (2026-12-31)

## Corpus Check
- 513 files · ~474,016 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 260 file(s) not represented in the graph (top: (none) 154, .ttf 54, .csv 39)

## Summary
- 4127 nodes · 7911 edges · 257 communities (193 shown, 64 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 36 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1112bc4c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- organizations/page.tsx
- verifyAuth
- middleware/auth.ts
- MentorPortal.tsx
- useAuth
- StartupDashboard.tsx
- competitiveAnalysisService.ts
- StartupsPage.tsx
- v1/startups/route.ts
- gray
- design_system.py
- StartupService
- session.ts
- notificationService.ts
- startup-dashboard/types.ts
- test_sync_brand_to_tokens.py
- mentorship-sessions/[id]/route.ts
- taskService.ts
- Tailwind CSS Utility Reference
- UI/UX Pro Max - Design Intelligence
- cip/core.py
- 📋 Trello Card Format - Work Completed
- Brand Guidelines v1.0
- Email Verification → Role Selection Flow - Implementation
- mentorAvailability.ts
- Design
- slide_search_core.py
- Canvas Design System
- logo/generate.py
- Page: Pre-Incubator Form (`/programs/preincubator`)
- Form & Input Components
- Tailwind CSS Responsive Design
- preincubator/page.tsx
- Typography Specifications
- html-token-validator.py
- TestTailwindConfigGenerator
- CoIncubationService
- @supabase/supabase-js
- startupService.ts
- Logo Usage Rules
- Component Specifications
- legal/page.tsx
- object
- Asset Approval Checklist
- Logo AI Prompt Engineering
- UI Styling Skill
- next
- Color Palette Management
- CIP Deliverable Guide
- States and Variants
- Complete Role Selection Flow - Final Implementation
- ✅ Changes Made
- Workflow
- Design System
- TailwindConfigGenerator
- AUTHENTICATION FLOW - COMPLETE AUDIT & FIXES
- Tailwind CSS Customization
- package.json
- dependencies
- programs/incubator/page.tsx
- icon/generate.py
- spacing
- render-html.py
- OnePagersSection.tsx
- generate-slide.py
- ✅ Authentication-Based Navigation Guard
- checked-components/page.tsx
- compilerOptions
- Routing by Task Type
- fetch-background.py
- shadcn/ui Theming & Customization
- 🚨 CRITICAL: Tenant Isolation Bug Fix
- ✅ Email Verification Fix - Test Summary
- Asset Organization Guide
- Primary Color Meanings
- Core Logo Types
- color
- shadcn/ui Accessibility Patterns
- Brand Consistency Checklist
- CIP Mockup Prompt Engineering
- Color Semantics
- DesignSystemGenerator
- pricingApi.ts
- DesignSystemPage
- Design Principles
- Design Principles
- fontSize
- ShadcnInstaller
- sync-brand-to-tokens.cjs
- CIP Design Reference
- Icon Design Reference
- Copywriting Formulas
- Copywriting Formulas
- json
- documents/[id]/route.ts
- Banner Design - Multi-Format Creative Banner System
- Messaging Framework
- Brand Voice Framework
- extract-colors.cjs
- validate-asset.cjs
- Layout Patterns
- Tailwind Integration
- radius
- Layout Patterns
- update.md
- Logo Design Reference
- Token Architecture
- design-tokens-starter.json
- Primitive Tokens
- validate-tokens.cjs
- card
- incubator/profile/route.ts
- analyze_ui_db.js
- Core Visual Elements
- inject-brand-context.cjs
- Brand
- CIP Design Style Guide
- embed-tokens.cjs
- services/apiClient.ts
- csv/route.ts
- test-roles-and-security.mjs
- database.ts
- Slide Strategies
- Component Tokens
- generate-tokens.cjs
- button
- duration
- Slide Strategies
- react
- v1/mous/route.ts
- middleware.ts
- BM25
- cip/generate.py
- MentorApplicationContent
- Tabs.tsx
- mentor/dashboard/route.ts
- TestGeneratedConfigIsValidJs
- BM25
- devDependencies
- availability/route.ts
- input
- Slides
- evaluations/[id]/route.ts
- ARBA Accelerator
- legal/route.ts
- app/incubator/page.tsx
- pricing/page.tsx
- read/route.ts
- Charts.tsx
- Event
- Slides Reference
- HTML Slide Template
- v1/mentors/route.ts
- HTML Slide Template
- check_users.js
- ref_fs
- invite-founder/route.ts
- notifications/[id]/route.ts
- incubator-renewal-reminder/route.ts
- competitive-analysis/route.ts
- evaluations/route.ts
- DatePicker.tsx
- emailTemplates.ts
- CompetitiveAnalysisTab.tsx
- Checkbox.tsx
- Brand Guidelines Template
- $type
- radius
- lg
- sm
- TextInput.tsx
- scripts
- SimpleLayout.tsx
- [id]/surveys/route.ts
- choose-startup/page.tsx
- padding-y
- xl
- none
- Database Configuration
- google-callback/route.ts
- Avatar.tsx
- Select.tsx
- PageHeader.tsx
- Badge.tsx
- 16
- 1
- 3
- 8
- destructive
- destructive-foreground
- muted
- primary-foreground
- ring
- secondary-foreground
- FileUpload.tsx
- MultiSelect.tsx
- next.config.mjs
- validation.ts
- Spinner.tsx
- Textarea.tsx
- super-admin/startups/route.ts
- test_tasks.mjs
- AGENTS.md
- slides-create.md
- create.md
- apply/route.ts
- startup/mous/route.ts
- submit/route.ts
- startup-reviews/route.ts
- score/route.ts
- choose-role/route.ts
- type/route.ts
- SessionReportModal.tsx
- funding/route.ts
- AvailabilityView
- postcss.config.mjs
- admin/index.ts
- co_incubations/models/index.ts
- co_incubations/routes/index.ts
- collaborators/routes/index.ts
- events/routes/index.ts
- notifications/index.ts
- payments/index.ts
- reports/index.ts
- vercel.json

## God Nodes (most connected - your core abstractions)
1. `verifyAuth()` - 302 edges
2. `next` - 210 edges
3. `handleApiError()` - 188 edges
4. `requireOrg()` - 163 edges
5. `react` - 147 edges
6. `lucide-react` - 122 edges
7. `supabaseAdmin` - 119 edges
8. `useAuth()` - 71 edges
9. `TailwindConfigGenerator` - 60 edges
10. `supabase` - 48 edges

## Surprising Connections (you probably didn't know these)
- `🔍 Root Cause Analysis` --references--> `StartupsPage()`  [INFERRED]
  MULTI_TENANT_ISOLATION_FIX.md → src/frontend/components/startups/StartupsPage.tsx
- `Tenant Isolation Enforced at Multiple Layers` --references--> `requireOrg()`  [INFERRED]
  MULTI_TENANT_ISOLATION_FIX.md → src/backend/middleware/tenant.ts
- `Dropdown/Menu Navigation` --references--> `Tab`  [INFERRED]
  .agents/skills/ui-styling/references/shadcn-accessibility.md → src/frontend/components/ui/Tabs.tsx
- `TestGeneratedConfigIsValidJs` --uses--> `TailwindConfigGenerator`  [INFERRED]
  .agents/skills/ui-styling/scripts/tests/test_tailwind_config_gen.py → .agents/skills/ui-styling/scripts/tailwind_config_gen.py
- `TestTailwindConfigGenerator` --uses--> `TailwindConfigGenerator`  [INFERRED]
  .agents/skills/ui-styling/scripts/tests/test_tailwind_config_gen.py → .agents/skills/ui-styling/scripts/tailwind_config_gen.py

## Import Cycles
- None detected.

## Communities (257 total, 64 thin omitted)

### Community 0 - "organizations/page.tsx"
Cohesion: 0.12
Nodes (20): @hookform/resolvers, jspdf-autotable, react-hook-form, extractFeatures(), fmtDate(), formatRelativeTime(), Organization, OrganizationsPage() (+12 more)

### Community 1 - "verifyAuth"
Cohesion: 0.07
Nodes (70): POST(), PUT(), POST(), POST(), POST(), PUT(), GET(), POST() (+62 more)

### Community 2 - "middleware/auth.ts"
Cohesion: 0.03
Nodes (84): dynamic, POST(), dynamic, GET(), POST(), GET(), dynamic, GET() (+76 more)

### Community 3 - "MentorPortal.tsx"
Cohesion: 0.09
Nodes (33): MentorAvailabilityPage(), MentorDashboardPage(), MentorFeedbackPage(), MentorProfilePage(), MentorSessionsPage(), MentorStartupDetailOverlayPage(), MentorStartupsPage(), NavItem (+25 more)

### Community 4 - "useAuth"
Cohesion: 0.06
Nodes (70): ErrorBoundary(), ApplicationItem, ApplicationsPage(), INITIAL_APPLICATIONS, LEGACY_MOCK_APPLICATIONS, ScoreBadge(), StatusBadge(), TypeBadge() (+62 more)

### Community 5 - "StartupDashboard.tsx"
Cohesion: 0.05
Nodes (57): axios, swr, StartupDashboardContent(), StartupDashboardPage(), StartupDetailPage(), detectFileType(), FileViewerModal(), FileViewerModalProps (+49 more)

### Community 6 - "competitiveAnalysisService.ts"
Cohesion: 0.25
Nodes (13): buildSearchQueries(), buildStartupInputContext(), callGroqChat(), decodeXmlEntities(), extractExecutedToolSources(), extractJsonObject(), fetchDuckDuckGoHtml(), fetchDuckDuckGoInstant() (+5 more)

### Community 7 - "StartupsPage.tsx"
Cohesion: 0.05
Nodes (57): AllocateInvestorModal(), AllocateInvestorModalProps, FALLBACK_INVESTORS, AllocateMentorModal(), AllocateMentorModalProps, LiveMentorOption, CoIncubationMouButton(), ActivityTabSection() (+49 more)

### Community 8 - "v1/startups/route.ts"
Cohesion: 0.18
Nodes (12): dynamic, GET(), PATCH(), POST(), resolveSessionIncubatorId(), dynamic, GET(), PATCH() (+4 more)

### Community 9 - "gray"
Cohesion: 0.05
Nodes (53): $type, $value, $type, $value, $type, $value, $type, $value (+45 more)

### Community 10 - "design_system.py"
Cohesion: 0.16
Nodes (4): format_ascii_box(), format_markdown(), generate_design_system(), format_output()

### Community 11 - "StartupService"
Cohesion: 0.07
Nodes (32): 1. Enhanced API Client (`src/services/apiClient.ts`), 2. Updated AuthContext (`src/frontend/context/AuthContext.tsx`), 3. Fixed StartupsPage (`src/frontend/components/startups/StartupsPage.tsx`), API Request Flow, Attack Prevention, 📊 Data Flow After Fix, 🚀 Deployment Checklist, 📋 Files Modified (+24 more)

### Community 12 - "session.ts"
Cohesion: 0.09
Nodes (35): POST(), POST(), POST(), POST(), validateEmail(), validateFounderName(), validatePassword(), ValidationError (+27 more)

### Community 13 - "notificationService.ts"
Cohesion: 0.07
Nodes (38): dynamic, POST(), dynamic, POST(), isValidUUID(), normalizeStage(), PUT(), VALID_TRANSITIONS (+30 more)

### Community 14 - "startup-dashboard/types.ts"
Cohesion: 0.16
Nodes (12): HeaderProps, StartupDashboardHeader(), ActivityLogItem, ApplicationSummary, CompetitiveAnalysisSource, CompetitorEntry, DashboardTab, DeckRevision (+4 more)

### Community 15 - "test_sync_brand_to_tokens.py"
Cohesion: 0.11
Nodes (16): _run(), test_creates_default_output_directory_when_missing(), test_dark_base_color_does_not_collapse_shades_to_black(), test_force_allows_sync_with_existing_css_token_source(), test_ignores_commented_root_custom_properties(), test_ignores_custom_properties_outside_root(), test_ignores_external_css_imports(), test_refuses_css_custom_property_source_without_force() (+8 more)

### Community 16 - "mentorship-sessions/[id]/route.ts"
Cohesion: 0.09
Nodes (37): isValidUUID(), Params, PUT(), resolveOrg(), isValidUUID(), Params, POST(), resolveOrg() (+29 more)

### Community 17 - "taskService.ts"
Cohesion: 0.08
Nodes (30): GET(), isValidUUID(), resolveOrg(), RouteParams, DELETE(), GET(), isValidUUID(), PUT() (+22 more)

### Community 18 - "Tailwind CSS Utility Reference"
Cohesion: 0.05
Nodes (43): Arbitrary Values, Aspect Ratio, Background Colors, Border Color, Border Radius, Border Style, Border Width, Borders (+35 more)

### Community 19 - "UI/UX Pro Max - Design Intelligence"
Cohesion: 0.05
Nodes (42): 1. Accessibility (CRITICAL), 2. Touch & Interaction (CRITICAL), 3. Performance (HIGH), 4. Layout & Responsive (HIGH), 5. Typography & Color (MEDIUM), 6. Animation (MEDIUM), 7. Style Selection (MEDIUM), 8. Charts & Data (LOW) (+34 more)

### Community 20 - "cip/core.py"
Cohesion: 0.07
Nodes (16): detect_domain(), get_cip_brief(), _load_csv(), search(), search_all(), _search_csv(), detect_domain(), _load_csv() (+8 more)

### Community 21 - "📋 Trello Card Format - Work Completed"
Cohesion: 0.05
Nodes (40): After, Attack Scenarios Prevented, Before, 📝 Bug Details, Card 1: Multi-Tenant Data Isolation - API Client Integration, Card 2: Organization Context Persistence, Card 3: Frontend Startup Loading - Organization Filter, Card 4: CRITICAL - Fix Fallback Data Bypass 🚨 (+32 more)

### Community 22 - "Brand Guidelines v1.0"
Cohesion: 0.05
Nodes (37): 1. Color Palette, 2. Typography, 3. Logo Usage, 4. Voice & Tone, 5. Imagery Guidelines, 6. Design Components, Accessibility, AI Image Generation (+29 more)

### Community 23 - "Email Verification → Role Selection Flow - Implementation"
Cohesion: 0.05
Nodes (37): ✅ ACCEPTANCE CRITERIA - ALL MET, 📊 API Contract Summary, Backend Logic:, ✅ COMPLETE IMPLEMENTATION, 🔄 Complete User Flow, 🚀 Deployment Notes, Email Verification → Role Selection Flow - Implementation, Error Codes and Responses (+29 more)

### Community 24 - "mentorAvailability.ts"
Cohesion: 0.14
Nodes (22): addHour(), DAY_KEYS, dynamic, GET(), MentorItem, MentorDrawerData, MentorProfileDrawerProps, ALL_DAYS (+14 more)

### Community 25 - "Design"
Cohesion: 0.05
Nodes (36): Banner Design (Built-in), Banner: Design Rules, Banner: Quick Size Reference, Banner: Top Art Styles, Banner: Workflow, CIP Design (Built-in), CIP: Generate Brief, CIP: Generate Mockups (+28 more)

### Community 26 - "slide_search_core.py"
Cohesion: 0.10
Nodes (16): format_context(), format_result(), main(), calculate_pattern_break(), detect_domain(), get_background_config(), get_color_for_emotion(), get_layout_for_goal() (+8 more)

### Community 27 - "Canvas Design System"
Cohesion: 0.06
Nodes (35): 1. Visual Communication First, 2. Minimal Text Integration, 3. Expert Craftsmanship, 4. Systematic Patterns, Analog Meditation, Approach, Canvas Boundaries, Canvas Design System (+27 more)

### Community 28 - "logo/generate.py"
Cohesion: 0.10
Nodes (20): _atlas_prediction_data(), _download_atlas_image(), _download_image(), _download_muapi_image(), enhance_prompt(), generate_batch(), generate_logo(), _generate_with_atlas() (+12 more)

### Community 29 - "Page: Pre-Incubator Form (`/programs/preincubator`)"
Cohesion: 0.06
Nodes (34): Admin / Dashboard Page, ARBA Accelerator Platform - Complete UI & Field Reference, File Structure, File Uploads, Incubator Success, Key Technical Notes, Page: Home (`/`), Page: Incubator Form (`/programs/incubator`) (+26 more)

### Community 30 - "Form & Input Components"
Cohesion: 0.06
Nodes (32): Accordion, Alert, Alert Dialog, Avatar, Badge, Button, Card, Checkbox (+24 more)

### Community 31 - "Tailwind CSS Responsive Design"
Cohesion: 0.06
Nodes (32): 1. Mobile-First Design, 2. Consistent Breakpoint Usage, 3. Test at Breakpoint Boundaries, 4. Use Container for Content Width, 5. Progressive Enhancement, 6. Avoid Too Many Breakpoints, Best Practices, Breakpoint System (+24 more)

### Community 32 - "preincubator/page.tsx"
Cohesion: 0.15
Nodes (14): FormData, INITIAL_FORM_DATA, PreIncubatorApplicationPage(), REASON_OPTIONS, STAGE_OPTIONS, STEPS, SUPPORT_OPTIONS, ApplicationData (+6 more)

### Community 33 - "Typography Specifications"
Cohesion: 0.06
Nodes (30): Accessibility, Base System, Best Practices, Clean & Modern, Common Font Pairings, Contrast Requirements, CSS Implementation, Editorial (+22 more)

### Community 34 - "html-token-validator.py"
Cohesion: 0.11
Nodes (12): get_context(), is_allowed_exception(), is_allowed_rgba(), is_inside_block(), load_css_variables(), main(), print_result(), print_summary() (+4 more)

### Community 36 - "CoIncubationService"
Cohesion: 0.15
Nodes (8): PUT(), GET(), POST(), CoIncubationRecord, CoIncubationService, DEFAULT_SHARED_SCOPE, RequestCoIncubationParams, UserContext

### Community 37 - "@supabase/supabase-js"
Cohesion: 0.10
Nodes (10): @supabase/supabase-js, { createClient }, env, envFile, fs, supabase, supabase, runTests() (+2 more)

### Community 38 - "startupService.ts"
Cohesion: 0.21
Nodes (11): dynamic, GET(), isUuid(), PATCH(), POST(), resolveSessionStartupId(), FOUNDER_MUTABLE_FIELDS, INCUBATOR_MUTABLE_FIELDS (+3 more)

### Community 39 - "Logo Usage Rules"
Cohesion: 0.07
Nodes (28): Absolute Don'ts, Approved Backgrounds, Before Using Logo, Clear Space, Co-branding, Color Rules, Color Usage, Color Variants (+20 more)

### Community 40 - "Component Specifications"
Cohesion: 0.07
Nodes (28): Alert, Anatomy, Anatomy, Anatomy, Anatomy, Anatomy, Badge, Button (+20 more)

### Community 41 - "legal/page.tsx"
Cohesion: 0.10
Nodes (29): formatDate(), getStatusBadge(), getTemplateIcon(), IncubatorLegalPage(), LegalDocument, LegalPageContent(), LegalTab, parseCopyrightMeta() (+21 more)

### Community 43 - "Asset Approval Checklist"
Cohesion: 0.08
Nodes (25): Accessibility, Archival, Asset Approval Checklist, Automation Support, Color Compliance, Common Issues & Fixes, Content Accessibility, Content Quality (+17 more)

### Community 44 - "Logo AI Prompt Engineering"
Cohesion: 0.08
Nodes (25): Common Pitfalls, Core Prompt Structure, Detailed Brief, Eco/Sustainable, Effective Keywords by Style, Fashion Brand, Healthcare, Industry-Specific Prompts (+17 more)

### Community 45 - "UI Styling Skill"
Cohesion: 0.08
Nodes (25): Accessibility Patterns, Alternative: Tailwind-Only Setup, Best Practices, Common Patterns, Component Layer: shadcn/ui, Component Library Guide, Component + Styling Setup, Core Stack (+17 more)

### Community 46 - "next"
Cohesion: 0.07
Nodes (28): next, POST(), GET(), PUT(), GET(), POST(), GET(), GET() (+20 more)

### Community 47 - "Color Palette Management"
Cohesion: 0.08
Nodes (24): Accessibility Requirements, Brand Compliance Validation, Checking Contrast, Color Documentation Format, Color Extraction, Color Palette Examples, Color Palette Management, Color System Structure (+16 more)

### Community 48 - "CIP Deliverable Guide"
Cohesion: 0.08
Nodes (24): Apparel, Business Card, Car/Sedan, CIP Deliverable Guide, Core Identity, Digital Assets, Email Signature, Envelope (+16 more)

### Community 49 - "States and Variants"
Cohesion: 0.08
Nodes (24): Accessibility, Accessibility Requirements, ARIA States, Color Contrast, Color Variants, Disabled States, Error Messages, Error States (+16 more)

### Community 50 - "Complete Role Selection Flow - Final Implementation"
Cohesion: 0.08
Nodes (24): 🔐 Backend Endpoint: POST /api/v1/auth/choose-role, ✅ Build Status, ✅ Complete Feature Checklist, Complete Role Selection Flow - Final Implementation, 📋 Complete User Flow (Now Working), Database State, 🚀 Deployment Ready, Error Handling (+16 more)

### Community 51 - "✅ Changes Made"
Cohesion: 0.08
Nodes (24): 1. **Signup Endpoint** (`/src/app/api/v1/auth/signup/route.ts`), 2. **Choose Role Page** (`/src/app/auth/choose-role/page.tsx`), 3. **Select Role Endpoint** (`/src/app/api/v1/auth/select-role/route.ts`), 4. **Signup Page** (`/src/app/signup/page.tsx`), 5. **Startup Application Page** (`/src/app/startup/application/page.tsx`), 6. **Login Endpoint** (`/src/app/api/v1/auth/login/route.ts`), 7. **AuthContext** (`/src/frontend/context/AuthContext.tsx`), ✅ Build Status (+16 more)

### Community 52 - "Workflow"
Cohesion: 0.08
Nodes (23): Art Direction Styles (Reuse from Banner), Color & Contrast, Design Best Practices, HTML Design Rules, HTML Template Structure, Option A: Chrome Headless CLI (Recommended — zero dependencies), Option B: Browser automation provided by the runtime, Option C: Playwright script (+15 more)

### Community 53 - "Design System"
Cohesion: 0.08
Nodes (23): Best Practices, Chart.js Integration, Command, Component Spec Pattern, Contextual Decision Flow, Decision System CSVs, Design System, Integration (+15 more)

### Community 55 - "AUTHENTICATION FLOW - COMPLETE AUDIT & FIXES"
Cohesion: 0.08
Nodes (23): **1. Signup Endpoint** (`/src/app/api/v1/auth/signup/route.ts`), **2. Login Endpoint** (`/src/app/api/v1/auth/login/route.ts`), **3. Login Frontend** (`/src/app/login/page.tsx`), **4. AuthContext** (`/src/frontend/context/AuthContext.tsx`), AUTHENTICATION FLOW - COMPLETE AUDIT & FIXES, ✅ BUILD STATUS, 🔄 COMPLETE AUTH FLOW (NOW WORKING), 🛠️ HOW TO TEST (+15 more)

### Community 56 - "Tailwind CSS Customization"
Cohesion: 0.09
Nodes (22): @apply Directive, Best Practices, Color Customization, Complete Tailwind Config, Configuration Examples, Content Configuration, Custom Color Palette, Custom Font Sizes (+14 more)

### Community 57 - "package.json"
Cohesion: 0.09
Nodes (22): name, private, version, @base-ui/react, class-variance-authority, clsx, eslint, eslint-config-next (+14 more)

### Community 58 - "dependencies"
Cohesion: 0.09
Nodes (23): dependencies, axios, @base-ui/react, class-variance-authority, clsx, framer-motion, @hookform/resolvers, jspdf (+15 more)

### Community 59 - "programs/incubator/page.tsx"
Cohesion: 0.22
Nodes (20): FormCheckboxGroup(), FormData, FormInput(), FormRadioGroup(), FormSelect(), FormStep, FormTextarea(), INCUBATOR_STEPS (+12 more)

### Community 60 - "icon/generate.py"
Cohesion: 0.16
Nodes (8): apply_color(), apply_viewbox_size(), extract_svgs(), generate_batch(), generate_icon(), generate_sizes(), load_env(), main()

### Community 61 - "spacing"
Cohesion: 0.09
Nodes (22): $type, $value, $type, $value, $type, $value, $type, $value (+14 more)

### Community 62 - "render-html.py"
Cohesion: 0.23
Nodes (4): generate_html(), get_deliverable_info(), get_image_base64(), main()

### Community 63 - "OnePagersSection.tsx"
Cohesion: 0.16
Nodes (20): jspdf, dynamic, GET(), handleReminderCron(), isAuthorizedCron(), POST(), PublicSharedOnePagerPage(), downloadInvestorOnePagerPdf() (+12 more)

### Community 64 - "generate-slide.py"
Cohesion: 0.13
Nodes (11): _e(), generate_chart_slide(), generate_cta_slide(), generate_deck(), generate_metrics_slide(), generate_problem_slide(), generate_solution_slide(), generate_testimonial_slide() (+3 more)

### Community 65 - "✅ Authentication-Based Navigation Guard"
Cohesion: 0.10
Nodes (20): 1. **Home Page (`src/app/page.tsx`)**, 2. **Login Page (`src/app/login/page.tsx`)**, 3. **Signup Page (`src/app/signup/page.tsx`)**, ✅ Authentication-Based Navigation Guard, Browser DevTools Verification, Changes Made, Check after logout, Check localStorage (when logged in) (+12 more)

### Community 66 - "checked-components/page.tsx"
Cohesion: 0.27
Nodes (9): Alert(), AlertProps, Card(), CardContent(), CardDescription(), CardFooter(), CardHeader(), CardProps (+1 more)

### Community 67 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+12 more)

### Community 68 - "Routing by Task Type"
Cohesion: 0.10
Nodes (19): Banner Design Tasks, Brand Identity Tasks, Component Creation, Corporate Identity Program Tasks, Design Routing Guide, Design System Migration, Icon Design Tasks, Implementation Tasks (+11 more)

### Community 69 - "fetch-background.py"
Cohesion: 0.15
Nodes (9): generate_css_for_background(), get_background_image(), get_curated_images(), get_overlay_css(), get_pexels_search_url(), load_backgrounds_config(), load_brand_colors(), main() (+1 more)

### Community 70 - "shadcn/ui Theming & Customization"
Cohesion: 0.10
Nodes (19): Base Color Presets, Best Practices, Color Customization, Color Format, Component Customization, CSS Variable System, Customize Styles, Customize Variants (+11 more)

### Community 71 - "🚨 CRITICAL: Tenant Isolation Bug Fix"
Cohesion: 0.10
Nodes (19): After Fix, Before Fix, 🚨 CRITICAL: Tenant Isolation Bug Fix, Database Check 🔍, Deployment Notes 📋, How to Verify the Fix ✅, Impact 📊, Key Changes (+11 more)

### Community 72 - "✅ Email Verification Fix - Test Summary"
Cohesion: 0.10
Nodes (19): After Clicking Verification Link:, All 15 Tests Passed ✅, Before Email Verification:, 📊 Database State After Fix, ✅ Deployment Ready, ✅ Email Verification Fix - Test Summary, 🔄 Email Verification Flow (NOW FIXED), FILE: `src/app/auth/verify-email/page.tsx` (+11 more)

### Community 73 - "Asset Organization Guide"
Cohesion: 0.11
Nodes (18): Asset Entry (manifest.json), Asset Organization Guide, By Campaign, By Status, By Type, Cleanup Workflow, Components, Directory Structure (+10 more)

### Community 74 - "Primary Color Meanings"
Cohesion: 0.11
Nodes (18): Accessibility Considerations, Analogous, Black, Blue, Color Combinations by Industry, Color Harmony Types, Complementary, Green (+10 more)

### Community 75 - "Core Logo Types"
Cohesion: 0.11
Nodes (18): 1. Wordmark (Logotype), 2. Lettermark (Monogram), 3. Pictorial Mark (Brand Mark), 4. Abstract Mark, 5. Mascot, 6. Emblem, 7. Combination Mark, Aesthetic Styles (+10 more)

### Community 76 - "color"
Cohesion: 0.11
Nodes (19): $type, $value, background, foreground, muted-foreground, primary, primary-hover, secondary (+11 more)

### Community 77 - "shadcn/ui Accessibility Patterns"
Cohesion: 0.07
Nodes (29): Accordion, Alert, ARIA Labels, Checkbox and Radio, Color Contrast, Command Palette Navigation, Component-Specific Patterns, Dialog/Modal Navigation (+21 more)

### Community 78 - "Brand Consistency Checklist"
Cohesion: 0.11
Nodes (17): Audit Frequency, Brand Consistency Checklist, Channel Audit, Collateral, Colors, Common Issues, Email, Imagery (+9 more)

### Community 79 - "CIP Mockup Prompt Engineering"
Cohesion: 0.11
Nodes (17): Apparel (Polo/T-Shirt), Base Prompt Structure, Business Card, CIP Mockup Prompt Engineering, Context Modifiers, Corporate Minimal, Deliverable-Specific Modifiers, Letterhead (+9 more)

### Community 80 - "Color Semantics"
Cohesion: 0.11
Nodes (17): Accent, Applying Semantic Tokens, Background & Foreground, Border & Ring, Color Semantics, Dark Mode Overrides, Destructive, Interactive States (+9 more)

### Community 82 - "pricingApi.ts"
Cohesion: 0.17
Nodes (17): CORE_TIER_NAMES, DELETE(), dynamic, Params, PUT(), updateTierSchema, dynamic, GET() (+9 more)

### Community 83 - "DesignSystemPage"
Cohesion: 0.23
Nodes (10): DesignSystemPage(), Action, Column, DataTable(), DataTableProps, Dropdown(), DropdownItem, DropdownProps (+2 more)

### Community 84 - "Design Principles"
Cohesion: 0.12
Nodes (15): 22 Art Direction Styles, Banner Sizes & Art Direction Styles Reference, Complete Banner Sizes, CTA Rules, Design Principles, Pinterest Research Queries, Print, Print Specs (+7 more)

### Community 85 - "Design Principles"
Cohesion: 0.12
Nodes (15): 22 Art Direction Styles, Banner Sizes & Art Direction Styles Reference, Complete Banner Sizes, CTA Rules, Design Principles, Pinterest Research Queries, Print, Print Specs (+7 more)

### Community 86 - "fontSize"
Cohesion: 0.12
Nodes (16): $type, $value, $type, $value, $type, $value, $type, $value (+8 more)

### Community 88 - "sync-brand-to-tokens.cjs"
Cohesion: 0.18
Nodes (12): adjustBrightness(), CSS_TOKEN_SOURCES, { execFileSync }, extractColorsFromMarkdown(), findExistingTokenSources(), fs, GENERATE_TOKENS_SCRIPT, generateColorScale() (+4 more)

### Community 89 - "CIP Design Reference"
Cohesion: 0.13
Nodes (14): CIP Brief (Start Here), CIP Design Reference, Commands, Deliverable Categories, Design Styles, Detailed References, Generate Mockups, HTML Presentation Features (+6 more)

### Community 90 - "Icon Design Reference"
Cohesion: 0.13
Nodes (14): Available Styles, CLI Options, Commands, Generate Batch Variations, Generate Multiple Sizes, Generate Single Icon, Icon Categories, Icon Design Reference (+6 more)

### Community 91 - "Copywriting Formulas"
Cohesion: 0.13
Nodes (14): AIDA (Attention-Interest-Desire-Action), Before-After-Bridge, Contrast Patterns, Copywriting Formulas, Core Formulas, Cost of Inaction, FAB (Features-Advantages-Benefits), Formula-to-Slide Mapping (+6 more)

### Community 92 - "Copywriting Formulas"
Cohesion: 0.13
Nodes (14): AIDA (Attention-Interest-Desire-Action), Before-After-Bridge, Contrast Patterns, Copywriting Formulas, Core Formulas, Cost of Inaction, FAB (Features-Advantages-Benefits), Formula-to-Slide Mapping (+6 more)

### Community 93 - "json"
Cohesion: 0.08
Nodes (11): format_brief(), format_results(), main(), format_output(), generate_design_brief(), main(), _run(), test_flags_hardcoded_hex_sharing_line_with_token() (+3 more)

### Community 94 - "documents/[id]/route.ts"
Cohesion: 0.27
Nodes (13): DELETE(), GET(), isValidUUID(), PUT(), resolveOrg(), RouteContext, ALLOWED_EXTENSIONS, calculateExpiryInfo() (+5 more)

### Community 95 - "Banner Design - Multi-Format Creative Banner System"
Cohesion: 0.14
Nodes (13): Art Direction Styles (Top 10), Available Resources, Banner Design - Multi-Format Creative Banner System, Banner Size Quick Reference, Design Rules, Security, Step 1: Gather Requirements (AskUserQuestion), Step 2: Research & Art Direction (+5 more)

### Community 96 - "Messaging Framework"
Cohesion: 0.14
Nodes (13): Core Statements, Elevator Pitches, Framework Structure, Message Architecture, Message by Audience, Message Testing, Messaging Framework, Mission Statement (+5 more)

### Community 97 - "Brand Voice Framework"
Cohesion: 0.14
Nodes (13): Brand Voice Framework, Character Spectrum, Emotion Spectrum, Language Spectrum, Step 1: Define Personality Traits, Step 2: Create Voice Chart, Step 3: Context Adaptation, Tone Spectrum (+5 more)

### Community 98 - "extract-colors.cjs"
Cohesion: 0.22
Nodes (11): calculateCompliance(), colorDistance(), displayPalette(), extractHexColors(), findNearestBrandColor(), fs, generateImageMagickCommand(), hexToRgb() (+3 more)

### Community 99 - "validate-asset.cjs"
Cohesion: 0.25
Nodes (13): checkManifest(), formatBytes(), formatOutput(), fs, main(), parseFilename(), path, RULES (+5 more)

### Community 100 - "Layout Patterns"
Cohesion: 0.14
Nodes (13): Card Styles, Component Variants, CSS Structures, Feature Grid (3 columns), Layout Decision Flow, Layout Patterns, Layout Selection by Use Case, Metric Styles (+5 more)

### Community 101 - "Tailwind Integration"
Cohesion: 0.14
Nodes (13): Animation Tokens, Base Layer, Button Example, Component Classes, CSS Variables Setup, Dark Mode Toggle, HSL Format Benefits, shadcn/ui Alignment (+5 more)

### Community 102 - "radius"
Cohesion: 0.19
Nodes (14): $type, $value, $type, $value, $type, $value, primitive, radius (+6 more)

### Community 103 - "Layout Patterns"
Cohesion: 0.14
Nodes (13): Card Styles, Component Variants, CSS Structures, Feature Grid (3 columns), Layout Decision Flow, Layout Patterns, Layout Selection by Use Case, Metric Styles (+5 more)

### Community 104 - "update.md"
Cohesion: 0.15
Nodes (12): Color Presets, Examples, Files Modified, Important, Overview, Skills Used, Step 1: Gather Brand Input, Step 2: Update Brand Guidelines (+4 more)

### Community 105 - "Logo Design Reference"
Cohesion: 0.15
Nodes (12): Available Styles, Color Psychology, Commands, Design Brief (Start Here), Detailed References, Generate Logo, Industry Defaults, Logo Design Reference (+4 more)

### Community 106 - "Token Architecture"
Cohesion: 0.15
Nodes (12): Categories, Dark Mode, File Organization, Layer 1: Primitive Tokens, Layer 2: Semantic Tokens, Layer 3: Component Tokens, Layer Overview, Migration from Flat Tokens (+4 more)

### Community 107 - "design-tokens-starter.json"
Cohesion: 0.15
Nodes (12): component, $type, $value, dark, semantic, $schema, $type, $value (+4 more)

### Community 108 - "Primitive Tokens"
Cohesion: 0.17
Nodes (11): Border Radius, Color Scales, Gray Scale, Motion / Duration, Primary Colors (Blue), Primitive Tokens, Shadows, Spacing Scale (+3 more)

### Community 109 - "validate-tokens.cjs"
Cohesion: 0.24
Nodes (11): extensions, formatReport(), fs, getFiles(), main(), parseArgs(), path, patterns (+3 more)

### Community 110 - "card"
Cohesion: 0.20
Nodes (12): $type, $value, bg, bg, padding, shadow, card, bg (+4 more)

### Community 111 - "incubator/profile/route.ts"
Cohesion: 0.50
Nodes (7): dynamic, ensureBucket(), GET(), PATCH(), POST(), resolveSessionIncubatorId(), signOnePagerUrl()

### Community 113 - "analyze_ui_db.js"
Cohesion: 0.17
Nodes (11): allUiFiles, dbCols, fs, getAllFiles(), match, missing, path, referencedFields (+3 more)

### Community 114 - "Core Visual Elements"
Cohesion: 0.18
Nodes (10): Color Palette, Colors, Core Visual Elements, Logo, Logo, Quick Checks, Typography, Typography (+2 more)

### Community 115 - "inject-brand-context.cjs"
Cohesion: 0.31
Nodes (10): extractColorsFromTable(), extractCoreAttributes(), extractHexColors(), extractImageStyle(), extractTypography(), extractVoice(), fs, generatePromptAddition() (+2 more)

### Community 116 - "Brand"
Cohesion: 0.18
Nodes (10): Brand, Brand Sync Workflow, Quick Start, References, Routing, Script Paths, Scripts, Subcommands (+2 more)

### Community 117 - "CIP Design Style Guide"
Cohesion: 0.18
Nodes (10): Bold Dynamic, CIP Design Style Guide, Classic Traditional, Color Psychology, Corporate Minimal, Fresh Modern, Luxury Premium, Modern Tech (+2 more)

### Community 118 - "embed-tokens.cjs"
Cohesion: 0.18
Nodes (8): args, fs, minimal, MINIMAL_TOKENS, path, projectRoot, tokensPath, wrapStyle

### Community 119 - "services/apiClient.ts"
Cohesion: 0.06
Nodes (40): BRAND_PRESETS, LOGO_PRESETS, PLAN_TIERS, PlanTier, SignupIncubatorContent(), SignupIncubatorPage(), formatDate(), getRenewalStatus() (+32 more)

### Community 120 - "csv/route.ts"
Cohesion: 0.60
Nodes (5): escapeCsvValue(), GET(), isValidUUID(), jsonToCsv(), resolveOrg()

### Community 121 - "test-roles-and-security.mjs"
Cohesion: 0.29
Nodes (8): assignDashboard(), checkCanCreateOrg(), checkStartupDashboardAccess(), DEFAULT_SUPERADMIN_EMAILS, isValidMockOrRealToken(), renderLandingButtons(), run(), verifyStartupOwnership()

### Community 122 - "database.ts"
Cohesion: 0.18
Nodes (10): CompositeTypes, Constants, Database, DatabaseWithoutInternals, DefaultSchema, Enums, Json, Tables (+2 more)

### Community 123 - "Slide Strategies"
Cohesion: 0.20
Nodes (9): Common Structures, Duarte Sparkline Pattern, Matching Strategy to Context, Product Demo (6 slides), Sales Pitch (9 slides), Search Commands, Slide Strategies, Strategy Selection (+1 more)

### Community 124 - "Component Tokens"
Cohesion: 0.20
Nodes (9): Alert Tokens, Badge Tokens, Button Tokens, Card Tokens, Component Tokens, Dialog/Modal Tokens, Input Tokens, Table Tokens (+1 more)

### Community 125 - "generate-tokens.cjs"
Cohesion: 0.36
Nodes (9): flattenTokens(), fs, generateCSS(), generateTailwind(), main(), parseArgs(), path, resolveReference() (+1 more)

### Community 126 - "button"
Cohesion: 0.20
Nodes (10): fg, font-size, hover-bg, button, $type, $value, $type, $value (+2 more)

### Community 127 - "duration"
Cohesion: 0.20
Nodes (10): fast, normal, slow, $type, $value, $type, $value, duration (+2 more)

### Community 128 - "Slide Strategies"
Cohesion: 0.20
Nodes (9): Common Structures, Duarte Sparkline Pattern, Matching Strategy to Context, Product Demo (6 slides), Sales Pitch (9 slides), Search Commands, Slide Strategies, Strategy Selection (+1 more)

### Community 130 - "react"
Cohesion: 0.03
Nodes (84): lucide-react, react, ApplyPage(), Incubator, MOCK_INCUBATORS, ChooseRolePage(), faqs, IncubatorPlansPage() (+76 more)

### Community 131 - "v1/mous/route.ts"
Cohesion: 0.54
Nodes (7): dynamic, ensureBucket(), GET(), PATCH(), POST(), resolveSessionIncubatorId(), signMouUrl()

### Community 132 - "middleware.ts"
Cohesion: 0.27
Nodes (11): applyNoStoreHeaders(), clearAuthCookies(), config, dashboardForRole(), extractAccessToken(), middleware(), NormalizedRole, normalizeRole() (+3 more)

### Community 133 - "BM25"
Cohesion: 0.09
Nodes (3): BM25, BM25, BM25

### Community 134 - "cip/generate.py"
Cohesion: 0.19
Nodes (7): build_cip_prompt(), check_logo_required(), generate_cip_set(), generate_with_nano_banana(), load_env(), load_logo_image(), main()

### Community 135 - "MentorApplicationContent"
Cohesion: 0.17
Nodes (10): detectSystemTimezone(), isValidLinkedInUrl(), isValidPhone(), MentorApplicationContent(), adjustExperience(), markTouched(), toggleDomain(), toggleStage() (+2 more)

### Community 137 - "mentor/dashboard/route.ts"
Cohesion: 0.36
Nodes (12): calcSessionMinutes(), computeStageProgress(), dynamic, GET(), isValidUUID(), normalizeProgramTrack(), normalizeStartup(), normalizeStartupStatus() (+4 more)

### Community 140 - "devDependencies"
Cohesion: 0.22
Nodes (9): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/node, @types/react, @types/react-dom (+1 more)

### Community 141 - "availability/route.ts"
Cohesion: 0.42
Nodes (8): GET(), getMentorAndSessionCount(), handleSetAvailability(), isValidUUID(), Params, POST(), PUT(), resolveOrg()

### Community 142 - "input"
Cohesion: 0.29
Nodes (8): padding-x, input, $type, $value, focus-ring, padding-x, $type, $value

### Community 143 - "Slides"
Cohesion: 0.25
Nodes (6): References (Knowledge Base), Routing, Script Paths, Slides, Subcommands, When to Use

### Community 144 - "evaluations/[id]/route.ts"
Cohesion: 0.60
Nodes (5): isValidUUID(), Params, PUT(), resolveEvaluatorId(), resolveOrg()

### Community 145 - "ARBA Accelerator"
Cohesion: 0.25
Nodes (7): ARBA Accelerator, Contact, Features, Getting Started, Project Structure, Tech Stack, What is this?

### Community 146 - "legal/route.ts"
Cohesion: 0.42
Nodes (9): DELETE(), dynamic, extractLegalBucketPath(), GET(), notifyPolicyPublished(), PATCH(), POST(), resolveSessionIncubatorId() (+1 more)

### Community 147 - "app/incubator/page.tsx"
Cohesion: 0.29
Nodes (9): DashboardPage(), DashboardStats, EventRow, formatMoney(), initialsOf(), MentorRow, OnePagersSection, stageBadgeClass() (+1 more)

### Community 148 - "pricing/page.tsx"
Cohesion: 0.27
Nodes (9): CORE_TIER_KEYS, ENV_FX_RATE, FEATURE_META, FeatureFlags, formatInrHint(), formatPriceDisplay(), mapRowToTier(), SuperAdminPricingPage() (+1 more)

### Community 149 - "read/route.ts"
Cohesion: 0.70
Nodes (4): isValidUUID(), Params, PUT(), resolveOrg()

### Community 150 - "Charts.tsx"
Cohesion: 0.32
Nodes (7): BarChart(), BarChartItem, LineChart(), LineChartPoint, PieChart(), PieChartSlice, ResponsiveContainer()

### Community 151 - "Event"
Cohesion: 0.43
Nodes (3): Event, EventRegistration, EventService

### Community 152 - "Slides Reference"
Cohesion: 0.29
Nodes (6): Key Features, Knowledge Base, Slides Reference, Usage, When to Use, Workflow

### Community 153 - "HTML Slide Template"
Cohesion: 0.29
Nodes (6): Animation Classes, Background Images, Base Structure, Chart.js Integration, CSS Variables Reference, HTML Slide Template

### Community 154 - "v1/mentors/route.ts"
Cohesion: 0.44
Nodes (8): GET(), isValidUUID(), POST(), resolveOrg(), computeMonthlyTargetHours(), getNowPartsInTimezone(), getOpenSlotsThisWeek(), normalizeWeeklyRanges()

### Community 155 - "HTML Slide Template"
Cohesion: 0.29
Nodes (6): Animation Classes, Background Images, Base Structure, Chart.js Integration, CSS Variables Reference, HTML Slide Template

### Community 156 - "check_users.js"
Cohesion: 0.29
Nodes (5): { createClient }, env, envFile, fs, supabase

### Community 157 - "ref_fs"
Cohesion: 0.09
Nodes (15): supabase, { createClient }, env, fs, sb, fs, match, schemaCols (+7 more)

### Community 158 - "invite-founder/route.ts"
Cohesion: 0.48
Nodes (6): dynamic, ensurePublicUserRecord(), markStartupInvited(), POST(), resolveSiteUrl(), sendViaResendFallback()

### Community 159 - "notifications/[id]/route.ts"
Cohesion: 0.67
Nodes (5): DELETE(), GET(), isValidUUID(), Params, resolveOrg()

### Community 160 - "incubator-renewal-reminder/route.ts"
Cohesion: 0.53
Nodes (5): dynamic, GET(), POST(), runHandler(), sendRenewalEmail()

### Community 161 - "competitive-analysis/route.ts"
Cohesion: 0.33
Nodes (6): dynamic, GET(), POST(), resolveAuthorizedStartup(), CompetitiveAnalysisService, CompetitiveAnalysisReport

### Community 162 - "evaluations/route.ts"
Cohesion: 0.73
Nodes (5): GET(), isValidUUID(), POST(), resolveEvaluatorId(), resolveOrg()

### Community 163 - "DatePicker.tsx"
Cohesion: 0.50
Nodes (3): DatePicker(), DatePickerProps, TimePicker()

### Community 165 - "CompetitiveAnalysisTab.tsx"
Cohesion: 0.31
Nodes (8): CompetitiveAnalysisTab(), CompetitiveAnalysisTabProps, formatDateTime(), getTypeBadgeClasses(), MANDATORY_STARTUP_FIELDS, MandatoryFieldSpec, PROGRESS_STEPS, renderMatrixStatusBadge()

### Community 166 - "Checkbox.tsx"
Cohesion: 0.33
Nodes (5): Checkbox(), CheckboxProps, RadioGroup(), RadioGroupProps, RadioOption

### Community 167 - "Brand Guidelines Template"
Cohesion: 0.40
Nodes (4): Brand Guidelines Template, Document Structure, Extractable Fields, Usage

### Community 168 - "$type"
Cohesion: 0.60
Nodes (5): $type, $value, border, border, border

### Community 169 - "radius"
Cohesion: 0.60
Nodes (5): radius, radius, radius, $type, $value

### Community 170 - "lg"
Cohesion: 0.60
Nodes (5): lg, $type, $value, lg, lg

### Community 171 - "sm"
Cohesion: 0.60
Nodes (5): sm, sm, sm, $type, $value

### Community 173 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, start

### Community 175 - "[id]/surveys/route.ts"
Cohesion: 0.50
Nodes (7): dynamic, GET(), isUuid(), PATCH(), POST(), resolveSessionIncubatorId(), verifyStartupAccess()

### Community 176 - "choose-startup/page.tsx"
Cohesion: 0.38
Nodes (4): ChooseStartupContent(), ChooseStartupPage(), getStageBadgeClasses(), StartupItem

### Community 177 - "padding-y"
Cohesion: 0.67
Nodes (4): padding-y, padding-y, $type, $value

### Community 178 - "xl"
Cohesion: 0.67
Nodes (4): xl, xl, $type, $value

### Community 179 - "none"
Cohesion: 0.67
Nodes (4): $type, $value, none, none

### Community 180 - "Database Configuration"
Cohesion: 0.50
Nodes (3): Connection Details, Database Configuration, Environment Variables

### Community 182 - "google-callback/route.ts"
Cohesion: 0.83
Nodes (3): GET(), handleOAuthCallback(), POST()

### Community 184 - "Select.tsx"
Cohesion: 0.50
Nodes (3): Option, Select(), SelectProps

### Community 185 - "PageHeader.tsx"
Cohesion: 0.50
Nodes (3): Breadcrumb, PageHeader(), PageHeaderProps

### Community 186 - "Badge.tsx"
Cohesion: 0.50
Nodes (3): Badge(), BadgeProps, BadgeVariant

### Community 187 - "16"
Cohesion: 0.67
Nodes (3): $type, $value, 16

### Community 188 - "1"
Cohesion: 0.67
Nodes (3): $type, $value, 1

### Community 189 - "3"
Cohesion: 0.67
Nodes (3): $type, $value, 3

### Community 190 - "8"
Cohesion: 0.67
Nodes (3): $type, $value, 8

### Community 191 - "destructive"
Cohesion: 0.67
Nodes (3): destructive, $type, $value

### Community 192 - "destructive-foreground"
Cohesion: 0.67
Nodes (3): destructive-foreground, $type, $value

### Community 193 - "muted"
Cohesion: 0.67
Nodes (3): muted, $type, $value

### Community 194 - "primary-foreground"
Cohesion: 0.67
Nodes (3): primary-foreground, $type, $value

### Community 195 - "ring"
Cohesion: 0.67
Nodes (3): ring, $type, $value

### Community 196 - "secondary-foreground"
Cohesion: 0.67
Nodes (3): secondary-foreground, $type, $value

### Community 203 - "super-admin/startups/route.ts"
Cohesion: 0.33
Nodes (5): zod, dynamic, GET(), patchStartupSchema, PUT()

### Community 208 - "apply/route.ts"
Cohesion: 0.60
Nodes (5): dynamic, GET(), isValidUUID(), POST(), resolveDbUser()

### Community 209 - "startup/mous/route.ts"
Cohesion: 0.53
Nodes (5): dynamic, GET(), isUuid(), resolveSessionStartupId(), signMouUrl()

### Community 210 - "submit/route.ts"
Cohesion: 0.60
Nodes (5): calculatePerformanceRating(), isValidUUID(), Params, POST(), resolveOrg()

### Community 211 - "startup-reviews/route.ts"
Cohesion: 0.67
Nodes (5): calculatePerformanceRating(), GET(), isValidUUID(), POST(), resolveOrg()

### Community 212 - "score/route.ts"
Cohesion: 0.60
Nodes (4): GET(), isValidUUID(), Params, resolveOrg()

### Community 213 - "choose-role/route.ts"
Cohesion: 0.50
Nodes (4): decodeJWT(), JwtPayload, POST(), VALID_ROLES

### Community 214 - "type/route.ts"
Cohesion: 0.60
Nodes (4): isValidUUID(), Params, PUT(), resolveOrg()

### Community 215 - "SessionReportModal.tsx"
Cohesion: 0.40
Nodes (4): ActionItemRow, PROGRESS_STATUSES, SessionReportModal(), SessionReportModalProps

### Community 216 - "funding/route.ts"
Cohesion: 0.83
Nodes (3): GET(), isValidUUID(), resolveOrg()

### Community 217 - "AvailabilityView"
Cohesion: 0.67
Nodes (3): AvailabilityView(), buildInitialWeeklyRanges(), StatusChip()

## Knowledge Gaps
- **1612 isolated node(s):** `fs`, `path`, `fs`, `path`, `fs` (+1607 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 2093 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **64 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `organizations/page.tsx`, `verifyAuth`, `middleware/auth.ts`, `react`, `v1/mous/route.ts`, `useAuth`, `MentorPortal.tsx`, `StartupDashboard.tsx`, `v1/startups/route.ts`, `mentor/dashboard/route.ts`, `StartupsPage.tsx`, `middleware.ts`, `session.ts`, `notificationService.ts`, `availability/route.ts`, `evaluations/[id]/route.ts`, `mentorship-sessions/[id]/route.ts`, `legal/route.ts`, `taskService.ts`, `app/incubator/page.tsx`, `read/route.ts`, `mentorAvailability.ts`, `v1/mentors/route.ts`, `invite-founder/route.ts`, `notifications/[id]/route.ts`, `incubator-renewal-reminder/route.ts`, `competitive-analysis/route.ts`, `evaluations/route.ts`, `preincubator/page.tsx`, `CoIncubationService`, `startupService.ts`, `SimpleLayout.tsx`, `[id]/surveys/route.ts`, `choose-startup/page.tsx`, `google-callback/route.ts`, `package.json`, `PageHeader.tsx`, `programs/incubator/page.tsx`, `OnePagersSection.tsx`, `validation.ts`, `super-admin/startups/route.ts`, `apply/route.ts`, `startup/mous/route.ts`, `pricingApi.ts`, `submit/route.ts`, `score/route.ts`, `choose-role/route.ts`, `type/route.ts`, `startup-reviews/route.ts`, `funding/route.ts`, `documents/[id]/route.ts`, `incubator/profile/route.ts`, `services/apiClient.ts`, `csv/route.ts`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._
- **What connects `fs`, `path`, `fs` to the rest of the system?**
  _1612 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `organizations/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11666666666666667 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `organizations/page.tsx`, `MentorPortal.tsx`, `useAuth`, `StartupDashboard.tsx`, `StartupsPage.tsx`, `Tabs.tsx`, `startup-dashboard/types.ts`, `app/incubator/page.tsx`, `pricing/page.tsx`, `Charts.tsx`, `mentorAvailability.ts`, `preincubator/page.tsx`, `DatePicker.tsx`, `CompetitiveAnalysisTab.tsx`, `Checkbox.tsx`, `legal/page.tsx`, `TextInput.tsx`, `SimpleLayout.tsx`, `choose-startup/page.tsx`, `Avatar.tsx`, `Select.tsx`, `package.json`, `PageHeader.tsx`, `programs/incubator/page.tsx`, `Badge.tsx`, `OnePagersSection.tsx`, `checked-components/page.tsx`, `FileUpload.tsx`, `MultiSelect.tsx`, `Spinner.tsx`, `Textarea.tsx`, `DesignSystemPage`, `SessionReportModal.tsx`, `services/apiClient.ts`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `verifyAuth` be split into smaller, more focused modules?**
  _Cohesion score 0.06665074056378405 - nodes in this community are weakly interconnected._
- **Why does `@supabase/supabase-js` connect `@supabase/supabase-js` to `middleware/auth.ts`, `react`, `useAuth`, `middleware.ts`, `session.ts`, `google-callback/route.ts`, `package.json`, `check_users.js`, `ref_fs`, `invite-founder/route.ts`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `middleware/auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.026948878093916263 - nodes in this community are weakly interconnected._