# Conflict Detection Rules

## Purpose
This document defines the criteria and methodology for identifying conflicts between different model responses during the meta-analysis phase.

## Conflict Categories

### 1. Factual Conflicts (事实冲突)
Disagreements about objective, verifiable facts.

**Identification Criteria:**
- Models cite different data points or statistics
- Models make contradictory claims about historical events
- Models disagree on technical specifications or measurements
- Models provide incompatible definitions

**Examples:**
- Model A: "The average response time is 200ms"
- Model B: "The average response time is 2000ms"

**Severity Assessment:**
- **High**: Core facts that fundamentally change the conclusion
- **Medium**: Supporting facts that influence but don't determine the conclusion
- **Low**: Peripheral facts that have minimal impact

**Resolution Approach:**
- Verify against authoritative sources
- Check for different contexts or time periods
- Identify which claim has stronger evidence
- Note if both could be true under different conditions

---

### 2. Logical Conflicts (逻辑冲突)
Disagreements in reasoning, even when starting from similar premises.

**Identification Criteria:**
- Models draw opposite conclusions from the same evidence
- Models use incompatible logical frameworks
- Models identify different causal relationships
- One model's reasoning contradicts another's

**Examples:**
- Model A: "Because X is true, therefore Y must follow"
- Model B: "Even though X is true, Y does not necessarily follow because of Z"

**Severity Assessment:**
- **High**: Fundamental logical errors that invalidate conclusions
- **Medium**: Questionable inferences that weaken arguments
- **Low**: Minor logical gaps that don't affect main conclusions

**Resolution Approach:**
- Map out the logical chain for each model
- Identify where the reasoning diverges
- Evaluate the validity of each logical step
- Determine which reasoning is more sound

---

### 3. Methodological Conflicts (方法论冲突)
Disagreements about the appropriate approach or framework for analysis.

**Identification Criteria:**
- Models use different analytical frameworks
- Models prioritize different evaluation criteria
- Models make different assumptions about scope or constraints
- Models apply different standards of evidence

**Examples:**
- Model A: Uses cost-benefit analysis
- Model B: Uses risk-first analysis
- Model C: Uses ethical framework

**Severity Assessment:**
- **High**: Fundamentally incompatible approaches that can't be reconciled
- **Medium**: Different but potentially complementary approaches
- **Low**: Minor methodological variations

**Resolution Approach:**
- Identify the implicit methodology each model uses
- Evaluate which methodology is most appropriate for the question
- Consider if multiple methodologies provide complementary insights
- Recommend the most suitable approach with justification

---

### 4. Value-Based Conflicts (价值观冲突)
Disagreements rooted in different priorities, values, or ethical frameworks.

**Identification Criteria:**
- Models prioritize different stakeholders
- Models weigh trade-offs differently
- Models apply different ethical principles
- Models have different risk tolerances

**Examples:**
- Model A: Prioritizes innovation over stability
- Model B: Prioritizes user privacy over functionality
- Model C: Prioritizes short-term gains over long-term sustainability

**Severity Assessment:**
- **High**: Fundamental value conflicts that lead to opposite recommendations
- **Medium**: Different priorities that suggest different approaches
- **Low**: Minor preference differences

**Resolution Approach:**
- Make the implicit values explicit
- Acknowledge that these are legitimate differences
- Frame recommendations conditionally: "If you prioritize X, then..."
- Don't pretend there's a purely objective answer

---

### 5. Scope Conflicts (范围冲突)
Disagreements about what the question is asking or what should be considered.

**Identification Criteria:**
- Models interpret the question differently
- Models consider different time horizons
- Models include or exclude different factors
- Models define key terms differently

**Examples:**
- Model A: Interprets "best solution" as most cost-effective
- Model B: Interprets "best solution" as most comprehensive
- Model C: Interprets "best solution" as fastest to implement

**Severity Assessment:**
- **High**: Fundamentally different interpretations of the question
- **Medium**: Different but reasonable scope boundaries
- **Low**: Minor differences in emphasis

**Resolution Approach:**
- Clarify the ambiguity in the original question
- Evaluate which interpretation is most reasonable
- Provide answers for multiple interpretations if needed
- Recommend clarifying the question with the user

---

### 6. Confidence Conflicts (确定性冲突)
Disagreements about the level of certainty or confidence in claims.

**Identification Criteria:**
- Models express different levels of confidence in the same claim
- Models disagree on what is proven vs. speculative
- Models have different thresholds for certainty
- Models acknowledge different levels of uncertainty

**Examples:**
- Model A: "This will definitely work"
- Model B: "This might work under certain conditions"
- Model C: "There's insufficient evidence to determine if this will work"

**Severity Assessment:**
- **High**: Overconfidence that could lead to poor decisions
- **Medium**: Reasonable disagreement about uncertainty
- **Low**: Minor differences in confidence expression

**Resolution Approach:**
- Evaluate the evidence supporting each confidence level
- Identify what would increase or decrease confidence
- Adopt the most epistemically humble position
- Clearly communicate uncertainty to the user

---

## Conflict Detection Process

### Step 1: Identify Potential Conflicts
Scan all responses for:
- Direct contradictions (A says X, B says not-X)
- Incompatible recommendations
- Different factual claims
- Divergent reasoning paths

### Step 2: Categorize Conflicts
For each identified conflict:
- Assign to one or more categories above
- Assess severity (High/Medium/Low)
- Note which models are involved

### Step 3: Analyze Root Causes
Determine why the conflict exists:
- Different data sources?
- Different assumptions?
- Different interpretations?
- Different values?
- Different methodologies?

### Step 4: Evaluate Resolvability
Determine if the conflict can be resolved:
- **Resolvable**: One position is clearly stronger based on evidence
- **Partially Resolvable**: Both have merit; context determines which is better
- **Unresolvable**: Legitimate disagreement based on values or incomplete information

### Step 5: Document Impact
Assess how the conflict affects the final recommendation:
- **Critical**: Must be resolved to make a recommendation
- **Important**: Significantly influences the recommendation
- **Minor**: Noted but doesn't change the recommendation

---

## Conflict Matrix Template

Use this template to document conflicts systematically:

```markdown
### Conflict #[N]: [Brief Title]

**Category**: [Factual/Logical/Methodological/Value-Based/Scope/Confidence]
**Severity**: [High/Medium/Low]
**Resolvability**: [Resolvable/Partially Resolvable/Unresolvable]

**Positions:**
- **Model A**: [Their claim/position]
  - Evidence: [What they cite]
  - Reasoning: [Their logic]
- **Model B**: [Their claim/position]
  - Evidence: [What they cite]
  - Reasoning: [Their logic]

**Root Cause**: [Why they disagree]

**Analysis**:
[Which position is stronger and why, or why both have merit]

**Impact on Decision**: [Critical/Important/Minor]
[How this affects the final recommendation]

**Resolution**:
[How to handle this conflict in the final recommendation]
```

---

## Quality Checklist

When detecting conflicts, ensure:
- [ ] You're identifying genuine conflicts, not just different phrasings
- [ ] You're not creating false conflicts by misinterpreting responses
- [ ] You've correctly categorized the type of conflict
- [ ] You've assessed severity based on impact, not just disagreement
- [ ] You've identified the root cause, not just the surface disagreement
- [ ] You've evaluated which position is stronger (if resolvable)
- [ ] You've documented how this affects the final recommendation

---

## Common Pitfalls to Avoid

❌ **False Conflicts**: Treating different emphases as contradictions
❌ **Overlooking Conflicts**: Missing subtle but important disagreements
❌ **Premature Resolution**: Declaring a conflict resolved without sufficient analysis
❌ **False Balance**: Treating all positions as equally valid when evidence favors one
❌ **Conflict Avoidance**: Downplaying significant conflicts to make synthesis easier

---

**Version:** 1.0
**Last Updated:** 2026-03-16
