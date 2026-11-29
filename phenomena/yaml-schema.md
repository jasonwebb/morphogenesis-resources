Phenomenon definitions are YAML lists stored in files organized by domain. File names and folders determine how phenomena are organized in the generated README.md file.

- `biology/plants.yaml` contains entries with category `biology` and subcategory `plants`.
- `geology/index.yaml` contains entries with category `geology` and no subcategory.

Use one mapping per entry. Omit optional fields when they are not known or do not apply.

```yaml
- name: Romanesco Broccoli
  description: A brief summary of the phenomenon and its relevance to digital morphogenesis.
  url: https://en.wikipedia.org/wiki/Romanesco_broccoli
  image: ../images/romanesco-broccoli.jpg
  related_topics:
    - recursion
    - self-similarity
    - growth
```

For Place entries, location fields are optional:

```yaml
- name: Tessellated Pavement
  city: Eaglehawk Neck
  region: Tasmania
  country: Australia
  continent: Oceania
```

| Field | Required | Description |
|---|---|---|
| `name` | Yes | Display name for the phenomenon. |
| `description` | Yes | Concise plain-text summary for index, search, or other metadata uses. |
| `url` | Yes | Canonical external reference URL. The generated index links the name here when present. |
| `related_topics` | Yes | YAML list of concepts, features, or processes related to the entry. |
| `city` | No, places only | Relevant city or locality. |
| `region` | No, places only | State, province, territory, or other subnational administrative area. |
| `country` | No, places only | Country containing the place. |
| `continent` | No, places only | Continent containing the place. |