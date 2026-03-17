# Prompt Engineering Guide

## Overview

This directory contains carefully designed prompt templates for the AI Debate & Decision System. These prompts guide AI models through structured debate and meta-analysis processes to produce high-quality, objective insights.

## File Structure

```
prompts/
├── debate-prompt-v1.txt              # Main debate prompt template
├── debate-prompt-variants.json       # A/B testing variants for different debate styles
├── rebuttal-structure.md             # Standard structure for rebuttals
├── summary-prompt-v1.txt             # Meta-analysis summary prompt
├── conflict-detection.md             # Rules for identifying conflicts
├── decision-output.schema.json       # JSON Schema for structured output
└── README.md                         # This file
```

## Usage Guide

### 1. Debate Phase Prompts

#### debate-prompt-v1.txt
**Purpose**: Guide models to critically analyze other participants' responses

**When to use**: After initial responses are collected and user triggers debate

**Variables to inject**:
- `{question}`: The original user question
- `{previous_responses}`: All model responses from the previous round

**Example usage**:
```python
from string import Template

with open('prompts/debate-prompt-v1.txt', 'r') as f:
    template = Template(f.read())

debate_prompt = template.substitute(
    question="Should we use microservices or monolith?",
    previous_responses=formatted_responses
)
```

**Expected output**: Structured rebuttals following the format defined in the prompt

---

#### debate-prompt-variants.json
**Purpose**: Provide different debate styles for A/B testing and context-specific optimization

**Available variants**:
1. **v1-rigorous**: Formal, evidence-focused (best for technical/scientific questions)
2. **v2-socratic**: Question-driven, probing assumptions (best for philosophical questions)
3. **v3-constructive**: Collaborative synthesis (best for brainstorming)
4. **v4-adversarial**: Devil's advocate (best for risk assessment)
5. **v5-pragmatic**: Implementation-focused (best for business decisions)

**Selection guide**:
```python
import json

with open('prompts/debate-prompt-variants.json', 'r') as f:
    variants = json.load(f)

# Select based on question type
question_type = "technical_questions"
recommended_variants = variants['selection_guide'][question_type]
# Returns: ["v1-rigorous", "v5-pragmatic"]

# Get the prompt
variant = variants['variants'][0]  # v1-rigorous
prompt = variant['prompt']
```

**A/B Testing**:
Run the same debate with different variants and measure:
- Specificity of critiques
- Evidence citation rate
- Novel insights generated
- User satisfaction

---

#### rebuttal-structure.md
**Purpose**: Define the standard structure for rebuttals to ensure quality and consistency

**When to use**:
- As reference documentation for prompt engineering
- To validate model outputs during debate phase
- To train evaluators on what constitutes a good rebuttal

**Key sections**:
- Standard format (Target → Issue → Evidence → Acknowledgment → Conclusion)
- Quality checklist
- Anti-patterns to avoid
- Language guidelines

**Integration**:
This structure is already embedded in `debate-prompt-v1.txt`, but can be used to:
- Validate outputs programmatically
- Provide feedback to models
- Train human evaluators

---

### 2. Summary Phase Prompts

#### summary-prompt-v1.txt
**Purpose**: Guide the meta-model to synthesize all responses into an objective analysis

**When to use**: After debate rounds complete (or user stops debate)

**Variables to inject**:
- `{question}`: The original user question
- `{initial_responses}`: First-round responses from all models
- `{debate_rounds}`: All debate exchanges (if applicable)

**Example usage**:
```python
from string import Template

with open('prompts/summary-prompt-v1.txt', 'r') as f:
    template = Template(f.read())

summary_prompt = template.substitute(
    question=original_question,
    initial_responses=format_responses(initial_round),
    debate_rounds=format_debates(all_debate_rounds)
)
```

**Expected output**: Structured markdown report following the template in the prompt

**Output validation**: Use `decision-output.schema.json` to validate the structured data

---

#### conflict-detection.md
**Purpose**: Define rules for identifying and categorizing conflicts between model responses

**Conflict categories**:
1. **Factual**: Different data or facts
2. **Logical**: Different reasoning from same premises
3. **Methodological**: Different analytical approaches
4. **Value-Based**: Different priorities or ethics
5. **Scope**: Different interpretations of the question
6. **Confidence**: Different certainty levels

**When to use**:
- During meta-analysis to systematically identify conflicts
- To train the meta-model on conflict detection
- To validate that conflicts are properly categorized

**Integration**:
The conflict detection rules are embedded in `summary-prompt-v1.txt`, but this document provides:
- Detailed examples for each category
- Severity assessment criteria
- Resolution approaches
- Conflict matrix template

---

#### decision-output.schema.json
**Purpose**: Define the structured JSON format for meta-analysis outputs

**When to use**:
- To validate meta-model outputs
- To ensure consistent API responses
- To generate typed interfaces for frontend

**Key sections**:
```json
{
  "metadata": {...},           // Session info, models involved
  "executive_summary": {...},  // High-level overview
  "consensus_points": {...},   // Areas of agreement
  "conflict_points": [...],    // Areas of disagreement
  "risk_assessment": {...},    // Risks and limitations
  "recommendation": {...},     // Primary and alternative recommendations
  "debate_quality": {...}      // Quality assessment
}
```

**Validation**:
```python
import json
import jsonschema

with open('prompts/decision-output.schema.json', 'r') as f:
    schema = json.load(f)

# Validate meta-model output
try:
    jsonschema.validate(instance=model_output, schema=schema)
    print("Output is valid")
except jsonschema.ValidationError as e:
    print(f"Validation error: {e.message}")
```

**Frontend integration**:
Generate TypeScript types from this schema:
```bash
npx json-schema-to-typescript decision-output.schema.json > types/DecisionOutput.ts
```

---

## Best Practices

### 1. Variable Injection
Always use safe string substitution to prevent prompt injection:

```python
# ✅ Good: Use Template or format with explicit variables
from string import Template
prompt = Template(template_str).substitute(question=user_input)

# ❌ Bad: Direct string concatenation
prompt = template_str + user_input  # Vulnerable to injection
```

### 2. Context Length Management
Monitor token counts to avoid exceeding model limits:

```python
import tiktoken

def estimate_tokens(text, model="gpt-4"):
    encoding = tiktoken.encoding_for_model(model)
    return len(encoding.encode(text))

# Check before sending
total_tokens = estimate_tokens(prompt) + estimate_tokens(context)
if total_tokens > 8000:  # Leave room for response
    # Truncate or summarize context
    context = truncate_context(context, max_tokens=6000)
```

### 3. Prompt Versioning
When updating prompts:
- Create new version files (e.g., `debate-prompt-v2.txt`)
- Document changes in git commit messages
- Run A/B tests before replacing production prompts
- Keep old versions for rollback

### 4. Multilingual Support
Current prompts are in English with Chinese section headers. To add full Chinese support:

```python
# Load language-specific prompt
language = user_preference  # 'en' or 'zh'
prompt_file = f'prompts/debate-prompt-v1-{language}.txt'

with open(prompt_file, 'r', encoding='utf-8') as f:
    template = f.read()
```

---

## Testing & Evaluation

### Debate Quality Metrics
Evaluate debate outputs on:
- **Specificity**: Are critiques concrete or vague?
- **Evidence**: Are claims supported with data/reasoning?
- **Relevance**: Do rebuttals address the actual arguments?
- **Constructiveness**: Do they advance understanding?

### Summary Quality Metrics
Evaluate meta-analysis outputs on:
- **Objectivity**: Is any model favored unfairly?
- **Completeness**: Are all perspectives represented?
- **Clarity**: Is the recommendation actionable?
- **Structure**: Does it follow the schema?

### Automated Validation
```python
def validate_debate_output(output):
    checks = {
        'has_quotes': '"' in output,
        'has_structure': all(marker in output for marker in
            ['Response to', 'Issue:', 'Evidence:', 'Conclusion:']),
        'min_length': len(output) > 200,
        'no_personal_attacks': not any(word in output.lower()
            for word in ['stupid', 'idiotic', 'wrong'])
    }
    return all(checks.values()), checks

def validate_summary_output(output):
    required_sections = [
        '# Meta-Analysis Report',
        '## 1. Consensus Points',
        '## 2. Conflict Points',
        '## 3. Risk Assessment',
        '## 4. Recommended Decision Path'
    ]
    return all(section in output for section in required_sections)
```

---

## Troubleshooting

### Issue: Models not following the structure
**Solution**:
- Add explicit examples in the prompt
- Use few-shot prompting with good examples
- Increase temperature for creativity, decrease for adherence

### Issue: Rebuttals are too aggressive
**Solution**:
- Emphasize "constructive" and "objective" in the prompt
- Add explicit anti-patterns to avoid
- Use the "constructive synthesis" variant (v3)

### Issue: Summary is biased toward certain models
**Solution**:
- Strengthen objectivity requirements in prompt
- Add explicit instruction to quote all models equally
- Validate output for balanced model representation

### Issue: Output doesn't match schema
**Solution**:
- Add schema structure directly in the prompt
- Use JSON mode if model supports it
- Post-process output to extract structured data

---

## Contributing

When adding new prompts:
1. Follow the naming convention: `{purpose}-prompt-v{version}.{ext}`
2. Document variables to inject
3. Provide usage examples
4. Add validation criteria
5. Update this README

---

## Version History

- **v1.0** (2026-03-16): Initial prompt templates
  - Debate prompt with structured rebuttal format
  - 5 debate style variants for A/B testing
  - Meta-analysis summary prompt
  - Conflict detection rules
  - JSON Schema for structured output

---

## License

These prompts are part of the AI Debate & Decision System and are subject to the project's license.

---

**Questions or suggestions?** Open an issue or submit a pull request.
