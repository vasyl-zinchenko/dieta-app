const localFoods = [
  { name: 'Вівсяні пластівці', aliases: ['вівсян', 'oat'], calories: 366 },
  { name: 'Вода', aliases: ['вода', 'water'], calories: 0 },
  { name: 'Молоко 2,5%', aliases: ['молоко', 'milk'], calories: 52 },
  { name: 'Молоко 1,5%', aliases: ['milk 1.5'], calories: 46 },
  { name: 'Яблуко', aliases: ['яблук', 'apple'], calories: 52 },
  { name: 'Груша', aliases: ['груш', 'pear'], calories: 57 },
  { name: 'Родзинки', aliases: ['родзин', 'ізюм', 'raisin'], calories: 299 },
  { name: 'Волоські горіхи', aliases: ['волоськ', 'горіх', 'walnut'], calories: 654 },
  { name: 'Мигдаль', aliases: ['мигдал', 'almond'], calories: 579 },
  { name: 'Яйце куряче', aliases: ['яйц', 'egg'], calories: 143 },
  { name: 'Капуста білокачанна', aliases: ['капуст', 'cabbage'], calories: 25 },
  { name: 'Морква', aliases: ['моркв', 'carrot'], calories: 41 },
  { name: 'Цибуля', aliases: ['цибул', 'onion'], calories: 40 },
  { name: 'Олія соняшникова', aliases: ['олія', 'oil'], calories: 884 },
  { name: 'Масло вершкове', aliases: ['масло', 'butter'], calories: 717 },
  { name: 'Хліб цільнозерновий', aliases: ['хліб', 'bread'], calories: 247 },
  { name: 'Пшоно сухе', aliases: ['пшоно', 'millet'], calories: 378 },
  { name: 'Гарбуз', aliases: ['гарбуз', 'pumpkin'], calories: 26 },
  { name: 'Кисломолочний сир 5%', aliases: ['кисломолочний сир', 'сир', 'cottage cheese'], calories: 121 },
  { name: 'Йогурт натуральний', aliases: ['йогурт', 'yogurt'], calories: 61 },
  { name: 'Манна крупа суха', aliases: ['манка', 'манна', 'semolina'], calories: 360 },
  { name: 'Борошно гречане', aliases: ['борошно гречане', 'buckwheat flour'], calories: 335 },
  { name: 'Гречка суха', aliases: ['гречка', 'buckwheat'], calories: 343 },
  { name: 'Рис сухий', aliases: ['рис', 'rice'], calories: 360 },
  { name: 'Перлова крупа суха', aliases: ['перлов', 'barley'], calories: 352 },
  { name: 'Пшенична крупа суха', aliases: ['пшенична крупа', 'wheat groats'], calories: 342 },
  { name: 'Картопля', aliases: ['картопл', 'potato'], calories: 77 },
  { name: 'Буряк', aliases: ['буряк', 'beet'], calories: 43 },
  { name: 'Квасоля варена', aliases: ['квасол', 'beans'], calories: 127 },
  { name: 'Сочевиця суха', aliases: ['сочевиц', 'lentil'], calories: 352 },
  { name: 'Горох сухий', aliases: ['горох', 'peas'], calories: 341 },
  { name: 'Куряче філе', aliases: ['куряче філе', 'chicken breast'], calories: 120 },
  { name: 'Куряче м’ясо', aliases: ['курк', 'chicken'], calories: 165 },
  { name: 'Куряча печінка', aliases: ['печінк', 'liver'], calories: 119 },
  { name: 'Хек', aliases: ['хек', 'hake'], calories: 86 },
  { name: 'Минтай', aliases: ['минтай', 'pollock'], calories: 92 },
  { name: 'Індичка', aliases: ['індич', 'turkey'], calories: 135 },
  { name: 'Помідор', aliases: ['помідор', 'томат', 'tomato'], calories: 18 },
  { name: 'Огірок', aliases: ['огірок', 'cucumber'], calories: 15 },
  { name: 'Перець солодкий', aliases: ['перець', 'pepper'], calories: 27 },
  { name: 'Броколі', aliases: ['броколі', 'broccoli'], calories: 34 },
  { name: 'Апельсин', aliases: ['апельсин', 'orange'], calories: 47 },
  { name: 'Мандарин', aliases: ['мандарин', 'tangerine'], calories: 53 },
  { name: 'Мед', aliases: ['мед', 'honey'], calories: 304 },
  { name: 'Чорний шоколад', aliases: ['шоколад', 'chocolate'], calories: 546 },
  { name: 'Насіння соняшнику', aliases: ['насіння', 'sunflower seed'], calories: 584 },
  { name: 'Сметана 15%', aliases: ['сметана', 'sour cream'], calories: 162 },
  { name: 'Кефір 1%', aliases: ['кефір', 'kefir'], calories: 40 },
]

function normalize(value) {
  return String(value).toLocaleLowerCase('uk-UA').replace(/[’'"]/g, '').trim()
}

function matchesSearch(text, query) {
  const textWords = normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const queryWords = normalize(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (!queryWords.length) return false
  return queryWords.every((queryWord) => textWords.some((textWord) => {
    const sharedPrefixLength = Math.min(4, queryWord.length, textWord.length)
    return queryWord.slice(0, sharedPrefixLength) === textWord.slice(0, sharedPrefixLength)
  }))
}

export function getLocalFood(name) {
  return localFoods.find((food) =>
    matchesSearch(food.name, name)
    || food.aliases.some((alias) => matchesSearch(alias, name)),
  ) || null
}
