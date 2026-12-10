# Counsel & Launch Liability Packet (Promethease-Aligned) · 2026-12-10

**Status: DRAFT FOR QUALIFIED COUNSEL. Nothing in this file is legal advice, and
nothing here substitutes for a signed determination under `gate:jurisdictions` or
counsel sign-off under `G5.8` / `docs/release-checklist.md` Part B.**

This packet compresses the legal and liability work required to launch Inherit.bio
publicly into a single, concrete document a healthcare/privacy attorney can review,
adjust, and sign in ~1–3 hours instead of drafting from scratch.

---

## 1. How Promethease limits liability — and how Inherit.bio compares

Promethease (originally River Road Bio LLC; acquired by MyHeritage Ltd.) has
operated consumer raw-DNA interpretation since 2008 outside FDA medical-device
clearance by maintaining five strict structural boundaries:

| Promethease pillar | What Promethease does | Inherit.bio status today | Gap to close with counsel |
| --- | --- | --- | --- |
| **1. Literature retrieval framing** | Explicitly frames the site as a *literature retrieval system* for personal, informational use only — never diagnosis, treatment, prevention, or medical advice. | **Already built.** `src/app/(marketing)/terms/page.tsx` §2 states informational/educational only, not a medical device, clinical confirmation required. Every figure renders `MODELLED` or `OBSERVED` with citations (`G4.2`). | Confirm with counsel that `MODELLED`/`OBSERVED` + literature-retrieval wording stays outside FDA IVD/LDT device classification (21st Century Cures Act § 3060(a)). |
| **2. Mandatory pre-upload acknowledgments** | Requires users to tick explicit acknowledgments *before* uploading: (a) Terms & Privacy acceptance, (b) accepting the risk of learning about a debilitating disease, (c) confirming findings with a clinical lab + doctor/genetic counselor before medical or reproductive decisions, (d) no predicted medication response. | **Partially built — stronger audit trail.** `own-upload-flow.tsx` enforces adult DOB + signed `consent.upload-self` and `consent.insurance-disclosure` stored in Postgres with timestamps and version pins. | Counsel to confirm whether to add explicit assumption-of-upsetting-findings and no-reproductive/medication-reliance bullets inside the pre-upload consent text or via G5.8 incorporation. |
| **3. Indemnification, assumption of risk, warranty exclusion & liability cap** | Terms explicitly include assumption of all risk (including unreplicated/false-positive research), user indemnification & hold harmless, "as is" / no warranties, and strict limitation of liability. | **Missing G5.8 anchored protective block.** Terms §7–§8 already have "as is" and a US$100 cap (plus dead "amount you paid" wording), but lack indemnification/hold-harmless, explicit assumption of risk, and no-reproductive-reliance anchors (`G5.8` open; `docs/protocol/legal-copy-proposed.md` pending). | Counsel reviews & approves the G5.8 protective block in §2 below and resolves the US$100 vs zero-figure liability cap (`legal-copy-proposed.md`). |
| **4. Corporate entity shield & minimal retention** | Operated behind a corporate entity (LLC / Ltd.), never as an individual's personal liability. Since April 2025, deletes uploaded DNA files and reports immediately after delivery to minimize breach liability. | **Open-source AGPL-3.0 + real immediate deletion.** No corporate entity is named on `/terms` yet. | Form a **Delaware LLC** (~\$90 filing + ~\$300/yr franchise tax + ~\$50–\$100/yr registered agent) as the operator named in `/terms` and `/privacy`, and optionally add Tech E&O / Cyber insurance once active users grow. |
| **5. Product scope discipline** | **Adult self-DNA only.** Promethease does *not* offer uploading another adult's DNA or embryo/IVF scoring. | **Solo `My Genome` is ALREADY live and permitted** without jurisdiction review (`data/jurisdictions.json`). All 12 Family / Portrait / Carrier-Match / Embryo capabilities are safely locked off (`unreviewed`) in production. | Launch **Phase 1 (My Genome)** first under the Promethease model; unlock Phase 2 (US consenting-adult Family/Carrier/Portrait) and Phase 3 (Embryo/IVF) only after signed counsel reviews in §3 below. |

---

## 2. Draft G5.8 anchored protective block for `/terms` (for counsel review)

Target file: `src/app/(marketing)/terms/page.tsx` (reconciles `G5.8` and
`docs/protocol/legal-copy-proposed.md`).

> **Counsel questions to answer before applying:**
> 1. Should Section 8 keep a hard monetary cap (e.g., **US\$100**, removing the dead *"or the amount you paid us"* clause since Inherit is permanently free) OR use the exclusion-plus-saving-clause drafted in `docs/protocol/legal-copy-proposed.md`? *(Note: keeping US\$100 requires a one-line carve-out in G5.7's copy gate; removing it deletes the only entry in `scripts/legal-fee-exceptions.json`.)*
> 2. Is Delaware LLC operator attribution + Delaware courts + consumer home-court saving clause enforceable for a free hosted open-source service?
> 3. Does incorporation by reference from the pre-upload consent screen to `#protective-disclaimers` satisfy enforceability in US states?

### Proposed anchored block (`id="protective-disclaimers"`)

```text
Protective disclaimers, assumption of risk, and indemnification

- Informational literature retrieval only — no clinical or reproductive reliance.
  Inherit matches your uploaded file against published scientific literature and
  statistical models for personal, educational use only. Reports may contain
  false positives, false negatives, unreplicated studies, or incomplete coverage
  of your file. Do not rely on Inherit for medical diagnosis, treatment,
  medication dosing, or reproductive or embryo-selection decisions. Always
  confirm any significant finding with an independent, clinically validated
  laboratory test and a licensed physician or genetic counselor.
- Assumption of risk.
  You use Inherit at your own risk, including the risk of encountering
  unexpected or distressing information about health predispositions, ancestry,
  or biological relationships.
- No sale, no payment, free export forever.
  Inherit does not charge fees for the hosted service, does not sell or train
  models on your genetic data, and provides free export and immediate deletion
  as contractual commitments.
- Provided "as is" without warranty.
  To the fullest extent permitted by applicable law, the service and all
  reports are provided "as is" and "as available" without any express or
  implied warranty of accuracy, completeness, merchantability, fitness for a
  particular purpose, or non-infringement.
- Indemnification.
  To the fullest extent permitted by applicable law, you agree to indemnify,
  defend, and hold harmless [OPERATING ENTITY LLC] and its members, officers,
  and open-source contributors from any third-party claim, damage, or expense
  arising from your breach of these terms, your unauthorized upload of another
  person's genetic data, or your clinical or reproductive reliance on a report.
- Governing law and forum.
  These terms are governed by the laws of the State of Delaware, USA, without
  regard to conflict-of-laws rules, and disputes will be resolved in state or
  federal courts in Delaware, except where mandatory consumer protection law in
  your jurisdiction grants non-waivable rights or a home-court forum.
```

---

## 3. Phased US launch strategy & statutory briefing for `docs/reviews/jurisdictions/`

Every restricted capability stays `unreviewed` in `data/jurisdictions.json` until a
qualified human reviewer completes and signs `docs/reviews/jurisdictions/{CODE}/{capability}.md`
matching `docs/reviews/jurisdictions/TEMPLATE.md` (`Signed-off-by: <reviewer>`).

### Recommended 3-phase rollout (lowest legal risk, lowest legal cost)

1. **Phase 1 — Launch NOW (My Genome only, Promethease parity)**
   - **Capabilities live:** `adult_self_analysis` (My Genome: health picture, carrier status, traits, ancestry, Neanderthal, BYOK/local AI Copilot, free export, instant deletion).
   - **Legal work needed:** Form Delaware LLC + ~1 hour counsel review of `/terms` (G5.8 block + liability cap) and `/privacy`.
   - **Jurisdiction reviews needed:** **Zero.** `adult_self_analysis` is already `permitted` in `data/jurisdictions.json`.

2. **Phase 2 — US consenting-adult Family features (9 capabilities)**
   - **Capabilities:** `third_party_adult_analysis`, `family_heritability`, `family_portrait`, `family_portrait_abo`, `family_portrait_rh`, `family_portrait_red_hair`, `family_portrait_lactase_persistence`, `family_portrait_earwax`, `carrier_match`.
   - **Key US federal & state statutes for counsel to evaluate:**
     - **Federal:** GINA (42 U.S.C. § 2000ff — employment/health insurance nondiscrimination; Inherit already collects `consent.insurance-disclosure` explaining GINA's exclusions for life/disability/long-term care insurance); HIPAA (45 C.F.R. Parts 160 & 164 — Inherit is a direct-to-consumer non-covered entity, not a clinic/lab); FTC Act § 5 (truthful, non-deceptive claims — reinforced by Inherit's `MODELLED`/`OBSERVED` provenance and comprehension gates); FDA 21st Century Cures Act § 3060(a) / General Wellness & informational software boundaries (non-diagnostic traits like ABO/Rh/red hair/lactase/earwax carry the lowest regulatory risk; `carrier_match` requires clear non-clinical confirmation warnings).
     - **High-scrutiny US states (counsel may advise enabling `US` states selectively or confirming Inherit's explicit written/electronic consent satisfies each statute):**
       - **Illinois GIPA** (410 ILCS 513 — statutory liquidated damages for unauthorized disclosure/release of genetic info; Inherit's explicit per-purpose directional consent + zero third-party ad/tracker sharing is designed specifically to satisfy written authorization).
       - **Florida Protecting DNA Privacy Act** (Fla. Stat. § 817.5655 — requires express consent for collection, retention, analysis, and disclosure; criminalizes non-consensual DNA analysis; Inherit's Path A/B quarantine-until-subject-confirmation directly addresses this).
       - **California GIPA** (Cal. Civ. Code § 56.18 et seq. — requires separate express consent for collection/use/disclosure, clear privacy notice, revocation, and destruction upon request; all built into Inherit).
       - **New York Civil Rights Law § 79-l** (requires informed written consent specifying test purpose, retention, and authorized recipients; no analysis without consent).
       - **Washington My Health My Data Act (MHMDA)** (RCW 19.373 — strict consent & deletion rights for consumer health/genetic data; Inherit already enforces immediate real deletion and zero sale).
     - **Tip to minimize legal fees:** Ask counsel to review the 5 non-clinical Family Portrait traits (`family_portrait_abo`, `family_portrait_rh`, `family_portrait_red_hair`, `family_portrait_lactase_persistence`, `family_portrait_earwax`) + `family_portrait` + `family_heritability` first (lowest regulatory risk), then `carrier_match` and `third_party_adult_analysis`.

3. **Phase 3 — Embryo / IVF capabilities (3 capabilities)**
   - **Capabilities:** `embryo_analysis`, `embryo_single_locus`, `embryo_statistical_estimate`.
   - **Why separate:** Reproductive/embryo selection carries materially higher regulatory and tort exposure (FDA LDT/SaMD scrutiny, potential wrongful-birth / reproductive-reliance claims, co-parent consent disputes, and strict EU/UK/state restrictions). Promethease deliberately does not offer embryo analysis. Keep these 3 capabilities `unreviewed` until dedicated reproductive-genetics / FDA counsel signs them off.

---

## 4. Operational checklist for the operator (owner)

1. Form a **Delaware LLC** (or equivalent limited-liability entity) and open a dedicated business bank account so personal assets are separated from the hosted service.
2. Send this file + `docs/protocol/legal-copy-proposed.md` + `src/app/(marketing)/terms/page.tsx` + `src/app/(marketing)/privacy/page.tsx` to a US health-tech / genetic-privacy attorney for a fixed-scope review (target: 1–2 hours for Phase 1 `/terms` + `/privacy`; 2–4 hours for Phase 2 US jurisdiction determinations).
3. Once counsel supplies final approved text for §2:
   - Apply the approved block to `src/app/(marketing)/terms/page.tsx` (and update `scripts/legal-fee-exceptions.json` if the monetary figure is removed).
   - Run `pnpm gate:legal` and record counsel's name and date in `docs/protocol/decisions.md`.
4. For each Phase 2/3 capability counsel approves:
   - Have counsel sign `docs/reviews/jurisdictions/{CODE}/{capability}.md` using `docs/reviews/jurisdictions/TEMPLATE.md` (`Signed-off-by: <counsel name>`).
   - Update `data/jurisdictions.json` and run `pnpm gate:jurisdictions`.
