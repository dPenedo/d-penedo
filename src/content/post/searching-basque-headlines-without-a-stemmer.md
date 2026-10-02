---
title: "Searching Basque headlines without a stemmer"
description: "How my bilingual news bot matches Basque and Spanish words by their first six letters, and where that crude trick breaks."
publishDate: "2026-10-02"
draft: true
tags:
  - python
  - data
---

<!--
BORRADOR (draft: true): no sale en el build de producción, solo con `pnpm dev`.
TODO(Daniel):
- publishDate: poner la fecha real al publicar.
- El repo de kiosko es privado: decidir si se enlaza (repo o t.me del bot) o se deja sin enlace.
- Contar por qué no usaste un stemmer (Snowball, lematizador para euskera...). El código no lo dice y no lo he inventado.
- ¿Añadir un ejemplo real de consulta y respuesta del bot (captura de Telegram)?
- Todo sale de noticias.py y bot.py de kiosko a 29 sep 2026 (commit dadac84); revisar si ha cambiado algo antes de publicar.
-->

Kiosko is a small Telegram bot I wrote to ask about the news in Spanish or Basque. It doesn't read articles: it reads the headlines that my [Basque media scraper](/posts/from-aws-lambda-to-my-own-managed-vps) stores in PostgreSQL twice a day, picks the ones related to the question, and hands them, numbered, to a language model that has to cite them. Every fact in the answer links back to the headline it came from.

The interesting part is the step in the middle: finding the right headlines. The model only sees what the search gives it, so if the search misses, the answer is "I don't know" even when the news is right there. And the search has to work in two languages that build words in very different ways.

## The problem: Basque glues things onto words

Spanish inflects: *financiación*, *financiar*, *financiado*. Annoying, but most of the variation is at the end of the word and the forms are few.

Basque is agglutinative. Case endings, postpositions and articles stick to the end of the noun, so the same word shows up in a headline in a dozen shapes:

- *tranbia* (tram), *tranbiari* (to the tram)
- *Gasteiz*, *Gasteizko* (of/from Gasteiz)

If someone asks "Zer dago Gasteizko tranbiari buruz?" (what's going on with the Gasteiz tram?), an exact word match against a headline that says *tranbia* finds nothing. That exact question is one of the examples in the bot's help message.

The usual answer is a stemmer or a lemmatizer. Kiosko doesn't use either. Its whole dependency list is `python-telegram-bot`, `openai` (as a client for OpenRouter), `psycopg` and `tzdata`.

## The trick: compare the first six letters

Instead of finding the real root of each word, the bot cuts every word to its first six characters and compares those:

```python
def _normalizar(texto: str) -> str:
    texto = unicodedata.normalize("NFKD", texto.lower())
    return "".join(c for c in texto if not unicodedata.combining(c))


# Raíz tosca por prefijo: el euskera pega sufijos (tranbia, tranbiari, Gasteizko) y el castellano flexiona
# (financiación, financiar); con 6 letras encajan casi siempre a costa de alguna coincidencia de más
RAIZ = 6


def _tokens(texto: str) -> set:
    return {t[:RAIZ] for t in re.findall(r"[a-z0-9]+", _normalizar(texto)) if len(t) >= 4 and t not in STOPWORDS}
```

The comment is in Spanish, like the rest of the repo, and it says the important bit already: a crude prefix "root"; with six letters the forms match almost always, at the cost of some extra matches.

Step by step:

1. Lowercase and decompose with NFKD, then drop the combining marks. That turns *financiación* into *financiacion*, so accents never break a match.
2. Split on anything that isn't `a-z0-9`.
3. Throw away words shorter than four letters and stopwords. The stopword list is a single hand-written set that mixes Spanish (*cuando*, *sobre*, *noticias*) and Basque (*zer*, *nola*, *buruz*, *albisteak*).
4. Keep the first six characters of what's left.

With that, the examples above collapse the way I wanted:

- *tranbia*, *tranbiari* → `tranbi`
- *Gasteiz*, *Gasteizko* → `gastei`
- *financiación*, *financiar* → `financ`

Each headline is reduced to a set of these prefixes once, when the bot loads the headlines, so a query is just a set intersection per headline.

## Ranking: IDF and nothing else

Matching prefixes is only half of it. A common word like *gobierno* shows up in a lot of headlines, and matching on it alone tells you very little. So every prefix gets an IDF weight computed over the headlines in memory (the last 90 days, one row per URL, because the scraper sees the same headline on every pass while it stays on the front page):

```python
df = Counter(t for tit in titulares for t in tit.tokens)
n = len(titulares) or 1
self.idf = {t: math.log(n / c) for t, c in df.items()}
```

Then the query keeps only the prefixes that are rare enough to mean something:

```python
def claves(self, consulta: str) -> set:
    """Raíces de la consulta que sirven para buscar."""
    # Descarta palabras que salen en casi todos los titulares; con solo palabras comunes
    # todos puntúan igual y el desempate por fecha devuelve los más recientes
    return {t for t in _tokens(consulta) if self.idf.get(t, 0) > 2.5}
```

An IDF above 2.5 means the prefix appears in fewer than n / e^2.5 headlines, roughly one in twelve. Anything more common than that is ignored. Without this cut, a question made only of common words gives every headline the same score, and the tie-break by date just returns the latest news, which looks like an answer but isn't one.

A headline's score is the sum of the IDF of the prefixes it shares with the question. The bot returns at most 12 headlines, and there's one more detail in how it picks them: it doesn't take the top 12 overall. It groups the candidates by keyword and takes them in rounds, one per keyword per round, so a keyword that matches lots of headlines can't fill all the slots and push out the one that matches the rarer word. The same headline published by several outlets (or in several sections of El País) only counts once, compared after normalizing the text.

## Follow-up questions

Chat questions are often follow-ups: "¿y eso cuándo fue?", "¿algo del último partido?". On their own they carry one useful keyword or none. So when a question has one keyword or fewer, the bot searches with the previous question and the new one joined together:

```python
if anteriores and len(hemeroteca.claves(pregunta)) <= 1:
    titulares = hemeroteca.buscar(" ".join(anteriores + [pregunta]))
else:
    titulares = hemeroteca.buscar(pregunta)
```

It's the same prefix machinery, just fed a longer string.

## Where it breaks

Six letters is a compromise, and it fails in both directions.

**Words that should match and don't.** Words with four or five letters are never cut, because they're already shorter than the prefix. So *Bilbo* stays `bilbo`, while *Bilboko* becomes `bilbok`, and they don't match. Spanish stem changes break it too: *gobierno* is `gobier`, *gobernar* is `gobern`.

**Words that match and shouldn't.** *partido* (a political party, or a match) and *partida* (a game, or a budget line) are both `partid`. Any two long words that share their first six letters are the same word as far as the bot is concerned.

The bot lives with the second kind more easily than the first. A wrong headline among the twelve costs a slot, and the model is told to answer only from what the headlines say and to say so when they're not enough. A missing headline is invisible: the model never learns it existed.

Changing `RAIZ` or the 2.5 threshold moves every query at once. To try a change, the repo has a `dev.sh` that opens an SSH tunnel to the production database and runs code inside the bot's container, so the search can be called directly with real questions, in both languages, against the real headlines.

<!-- TODO(Daniel): cierre. ¿Qué harías después (stemmer de verdad, prefijo variable según el idioma, embeddings) o qué aprendiste? No lo invento. -->
