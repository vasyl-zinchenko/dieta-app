<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { getDailyJoy, getDailyTip, getDayMenu } from './menu'
import { getLocalFood } from './foodData'

const STORAGE_KEY = 'diieta-app-data-v1'
const today = new Date()
const localIso = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const isDecemberProgram = today.getFullYear() === 2026 && today.getMonth() === 11
const initialDate = isDecemberProgram ? localIso(today) : '2026-12-01'
const blankData = () => ({
  profile: {
    age: 60,
    weight: 90,
    height: 164,
    goalWeight: 86,
    activity: 'low',
    medicalNotes: '',
    coffeeCups: 2,
  },
  meals: {},
  extras: {},
  weights: [{ date: '2026-12-01', weight: 90 }],
})

function readData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return blankData()
    const parsed = JSON.parse(saved)
    const defaults = blankData()
    const savedProfile = { ...parsed.profile }
    delete savedProfile.foodDataApiKey
    return {
      ...defaults,
      ...parsed,
      profile: { ...defaults.profile, ...savedProfile },
      meals: parsed.meals && typeof parsed.meals === 'object' ? parsed.meals : {},
      extras: parsed.extras && typeof parsed.extras === 'object' ? parsed.extras : {},
      weights: Array.isArray(parsed.weights) ? parsed.weights : defaults.weights,
    }
  } catch (error) {
    console.error('Не вдалося прочитати локальні дані:', error)
    return blankData()
  }
}

const data = reactive(readData())
watch(data, (value) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch (error) {
    console.error('Не вдалося зберегти дані на пристрої:', error)
  }
}, { deep: true, immediate: true })

const selectedDate = ref(initialDate)
const activeTab = ref('today')
const settingsOpen = ref(false)
const addFoodOpen = ref(false)
const alternativesFor = ref(null)
const editingExtraId = ref(null)
const importInput = ref(null)
const importMessage = ref('')
const ingredientEditor = ref(null)
const newIngredient = reactive({ name: '', grams: 100, caloriesPer100: '' })
const ingredientFormError = ref('')
const mealForm = reactive({ name: '', quantity: '', calories: '', time: '16:30' })
const weightForm = reactive({ date: initialDate, weight: '' })
const editingSettings = reactive({ ...data.profile })

const dateObject = computed(() => new Date(`${selectedDate.value}T12:00:00`))
const dayNumber = computed(() => dateObject.value.getDate())
const isProgramDate = computed(() => dateObject.value.getFullYear() === 2026 && dateObject.value.getMonth() === 11)
const formattedDate = computed(() => new Intl.DateTimeFormat('uk-UA', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
}).format(dateObject.value))
const profile = computed(() => data.profile)
const activityFactors = { low: 1.2, light: 1.375, moderate: 1.55 }
const restingEnergy = computed(() => Math.round(
  10 * Number(profile.value.weight) + 6.25 * Number(profile.value.height) - 5 * Number(profile.value.age) - 161,
))
const dailyTarget = computed(() => Math.max(
  1200,
  Math.round(restingEnergy.value * (activityFactors[profile.value.activity] || activityFactors.low) * 0.85 / 10) * 10,
))
const plan = computed(() => isProgramDate.value ? getDayMenu(dayNumber.value) : [])
const dayKey = computed(() => selectedDate.value)
const portions = computed(() => data.meals[dayKey.value] || {})
const extraFoods = computed(() => data.extras[dayKey.value] || [])
const activeMeals = computed(() => plan.value.map((meal) => {
  const record = portions.value[meal.id] || {}
  const selected = { ...meal, ...record.replacement, id: meal.id, original: meal }
  const ingredients = record.customIngredients || parseIngredients(selected.ingredients)
  const ingredientCalories = totalIngredientCalories(ingredients)
  const calories = record.customIngredients
    ? Math.max(0, Math.round(Number(record.baseRecipeCalories) + ingredientCalories - Number(record.baseIngredientCalories)))
    : Number(selected.calories)

  return {
    ...selected,
    title: record.customTitle || selected.title,
    calories,
    ingredientItems: ingredients,
    ingredients: record.customIngredients
      ? formatIngredients(ingredients)
      : selected.ingredients,
  }
}))
const mealCalories = computed(() => activeMeals.value.reduce((sum, meal) => {
  const portion = portions.value[meal.id]?.portion || 0
  return sum + Math.round(meal.calories * portion)
}, 0))
const extraCalories = computed(() => extraFoods.value.reduce((sum, item) => sum + Number(item.calories || 0), 0))
const consumed = computed(() => mealCalories.value + extraCalories.value)
const remaining = computed(() => Math.max(0, dailyTarget.value - consumed.value))
const overage = computed(() => Math.max(0, consumed.value - dailyTarget.value))
const progressWidth = computed(() => Math.min(100, Math.round(consumed.value / dailyTarget.value * 100)))
const currentWeight = computed(() => {
  const latest = [...data.weights].sort((a, b) => b.date.localeCompare(a.date))[0]
  return latest ? Number(latest.weight) : Number(profile.value.weight)
})
const weightChange = computed(() => Number((90 - currentWeight.value).toFixed(1)))
const calendarDays = Array.from({ length: 31 }, (_, index) => index + 1)
const calendarOffset = new Date(2026, 11, 1).getDay()
const weekdayLabels = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const tip = computed(() => getDailyTip(dayNumber.value))
const joy = computed(() => getDailyJoy(dayNumber.value))
const weeklyWeight = computed(() => [...data.weights].sort((a, b) => a.date.localeCompare(b.date)))
const averageCalories = computed(() => {
  const loggedDays = Object.entries(data.meals).map(([date, meals]) => {
    const day = Number(date.slice(-2))
    const baseMeals = date.startsWith('2026-12-') ? getDayMenu(day) : []
    const mealTotal = Object.entries(meals).reduce((sum, [id, record]) => {
      const base = baseMeals.find((meal) => meal.id === id)
      const selected = { ...base, ...record.replacement }
      const calories = record.customIngredients
        ? Math.max(0, Math.round(Number(record.baseRecipeCalories) + totalIngredientCalories(record.customIngredients) - Number(record.baseIngredientCalories)))
        : Number(selected.calories || 0)
      return sum + Math.round(Number(record.portion || 0) * calories)
    }, 0)
    const extrasTotal = (data.extras[date] || []).reduce((sum, item) => sum + Number(item.calories || 0), 0)
    return { date, total: mealTotal + extrasTotal }
  }).filter((item) => item.total > 0)
  return loggedDays.length ? Math.round(loggedDays.reduce((sum, item) => sum + item.total, 0) / loggedDays.length) : 0
})
const completedDays = computed(() => Object.entries(data.meals).filter(([date, meals]) =>
  date.startsWith('2026-12') && Object.values(meals).filter((item) => Number(item.portion) > 0).length >= 4,
).length)
const chartPoints = computed(() => {
  const logs = weeklyWeight.value
  if (!logs.length) return ''
  const values = logs.map((entry) => Number(entry.weight))
  const min = Math.min(...values, 85)
  const max = Math.max(...values, 95)
  const range = Math.max(1, max - min)
  return logs.map((entry, index) => {
    const x = logs.length === 1 ? 50 : 10 + index * 80 / (logs.length - 1)
    const y = 90 - ((Number(entry.weight) - min) / range) * 75
    return `${x},${y}`
  }).join(' ')
})

function goToToday() {
  activeTab.value = 'today'
  selectDay(isDecemberProgram ? today.getDate() : 1)
}

function openSettings() {
  Object.assign(editingSettings, data.profile)
  settingsOpen.value = true
}

function selectDay(day) {
  if (day < 1 || day > 31) return
  selectedDate.value = `2026-12-${String(day).padStart(2, '0')}`
  weightForm.date = selectedDate.value
  activeTab.value = 'today'
}

function shiftDay(offset) {
  const next = new Date(`${selectedDate.value}T12:00:00`)
  next.setDate(next.getDate() + offset)
  if (next.getFullYear() === 2026 && next.getMonth() === 11) selectDay(next.getDate())
}

function dayStatus(day) {
  const key = `2026-12-${String(day).padStart(2, '0')}`
  const current = new Date()
  const dayDate = new Date(`${key}T12:00:00`)
  if (dayDate.toDateString() === current.toDateString()) return 'Сьогодні'
  if (dayDate < new Date(current.getFullYear(), current.getMonth(), current.getDate())) {
    return data.meals[key] ? 'Є записи' : 'Минув'
  }
  return 'Попереду'
}

function portionFor(mealId) {
  return Number(portions.value[mealId]?.portion || 0)
}

function makeIngredient(name, grams) {
  const food = getLocalFood(name)
  return {
    id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    name,
    grams,
    caloriesPer100: food?.calories ?? 0,
  }
}

function suggestIngredientCalories() {
  const food = getLocalFood(newIngredient.name)
  if (food) newIngredient.caloriesPer100 = food.calories
}

function parseIngredients(description = '') {
  const unitPattern = /^(.+?)\s+((?:\d+(?:[.,]\d+)?|[¼½¾])\s*)(г|мл|шт\.?)$/i
  const fractions = { '¼': 0.25, '½': 0.5, '¾': 0.75 }

  return String(description).split(',').map((part) => {
    const match = part.trim().match(unitPattern)
    if (!match) return null
    const quantity = fractions[match[2].trim()] ?? Number(match[2].replace(',', '.'))
    const unit = match[3].toLocaleLowerCase('uk-UA')
    const grams = Math.round(quantity * (unit.startsWith('шт') ? 50 : 1))
    return makeIngredient(match[1].trim(), grams)
  }).filter(Boolean)
}

function totalIngredientCalories(ingredients = []) {
  return ingredients.reduce((sum, item) =>
    sum + Number(item.grams || 0) * Number(item.caloriesPer100 || 0) / 100, 0,
  )
}

function formatIngredients(ingredients) {
  return ingredients.map((item) => `${item.name} — ${item.grams} г`).join(', ')
}

const ingredientCalories = computed(() => ingredientEditor.value
  ? Math.max(0, Math.round(
    ingredientEditor.value.baseRecipeCalories
    + totalIngredientCalories(ingredientEditor.value.items)
    - ingredientEditor.value.baseIngredientCalories,
  ))
  : 0)

function openIngredientEditor(meal) {
  const existing = portions.value[meal.id] || {}
  const items = (existing.customIngredients || parseIngredients(meal.ingredients))
    .map((item) => ({ ...item }))
  const baseIngredientCalories = existing.customIngredients
    ? Number(existing.baseIngredientCalories)
    : totalIngredientCalories(items)

  ingredientEditor.value = {
    mealId: meal.id,
    title: existing.customTitle || meal.title,
    baseRecipeCalories: existing.customIngredients
      ? Number(existing.baseRecipeCalories)
      : Number(meal.calories),
    baseIngredientCalories,
    items,
  }
  newIngredient.name = ''
  newIngredient.grams = 100
  newIngredient.caloriesPer100 = ''
  ingredientFormError.value = ''
}

function closeIngredientEditor() {
  ingredientEditor.value = null
}

function addIngredient() {
  const name = newIngredient.name.trim()
  const grams = Number(newIngredient.grams)
  const caloriesPer100 = Number(newIngredient.caloriesPer100)
  if (!name || !Number.isFinite(grams) || grams <= 0 || grams > 5000
    || !Number.isFinite(caloriesPer100) || caloriesPer100 < 0 || caloriesPer100 > 900) {
    ingredientFormError.value = 'Вкажи назву, грами (до 5000) та калорійність на 100 г (від 0 до 900).'
    return
  }
  ingredientEditor.value.items.push({
    id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    name,
    grams,
    caloriesPer100,
    source: 'Введено вручну',
  })
  newIngredient.name = ''
  newIngredient.grams = 100
  newIngredient.caloriesPer100 = ''
  ingredientFormError.value = ''
}

function removeIngredient(index) {
  ingredientEditor.value.items.splice(index, 1)
}

function saveIngredientEdits() {
  const editor = ingredientEditor.value
  if (!editor) return
  const invalidIngredient = editor.items.some((item) =>
    !item.name.trim()
    || !Number.isFinite(Number(item.grams))
    || Number(item.grams) < 0
    || Number(item.grams) > 5000
    || !Number.isFinite(Number(item.caloriesPer100))
    || Number(item.caloriesPer100) < 0
    || Number(item.caloriesPer100) > 900,
  )
  if (invalidIngredient) {
    ingredientFormError.value = 'Перевір назву, кількість грамів і калорійність кожного інгредієнта.'
    return
  }
  ingredientFormError.value = ''
  if (!data.meals[dayKey.value]) data.meals[dayKey.value] = {}
  const current = data.meals[dayKey.value][editor.mealId] || { portion: 0 }
  data.meals[dayKey.value][editor.mealId] = {
    ...current,
    customTitle: editor.title.trim() || 'Страва з оновленим складом',
    customIngredients: editor.items.map((item) => ({ ...item, grams: Number(item.grams) || 0 })),
    baseRecipeCalories: editor.baseRecipeCalories,
    baseIngredientCalories: editor.baseIngredientCalories,
  }
  closeIngredientEditor()
}

function toggleMeal(meal) {
  if (!data.meals[dayKey.value]) data.meals[dayKey.value] = {}
  const current = portionFor(meal.id)
  if (current > 0) {
    delete data.meals[dayKey.value][meal.id]
  } else {
    data.meals[dayKey.value][meal.id] = { portion: 1, replacement: portions.value[meal.id]?.replacement }
  }
}

function setPortion(meal, value) {
  if (!data.meals[dayKey.value]) data.meals[dayKey.value] = {}
  const existing = data.meals[dayKey.value][meal.id] || { replacement: null }
  if (Number(value) === 0) {
    delete data.meals[dayKey.value][meal.id]
    return
  }
  data.meals[dayKey.value][meal.id] = { ...existing, portion: Number(value) }
}

function openAlternatives(meal) {
  alternativesFor.value = meal
}

function chooseAlternative(alternative) {
  const meal = alternativesFor.value
  if (!meal) return
  if (portionFor(meal.id) && !window.confirm('Страва вже позначена як з’їдена. Замінити її та перерахувати калорії?')) return
  if (!data.meals[dayKey.value]) data.meals[dayKey.value] = {}
  const current = data.meals[dayKey.value][meal.id] || { portion: 0 }
  data.meals[dayKey.value][meal.id] = {
    ...current,
    replacement: alternative,
    customTitle: null,
    customIngredients: null,
    baseRecipeCalories: null,
    baseIngredientCalories: null,
  }
  alternativesFor.value = null
}

function openAddFood(item = null) {
  editingExtraId.value = item?.id || null
  mealForm.name = item?.name || ''
  mealForm.quantity = item?.quantity || ''
  mealForm.calories = item?.calories || ''
  mealForm.time = item?.time || '16:30'
  addFoodOpen.value = true
}

function saveExtra() {
  const calories = Number(mealForm.calories)
  if (!Number.isFinite(calories) || calories < 0 || calories > 5000) return
  if (!data.extras[dayKey.value]) data.extras[dayKey.value] = []
  const item = {
    id: editingExtraId.value || (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`),
    name: mealForm.name.trim() || 'Додаткові калорії',
    quantity: mealForm.quantity.trim(),
    calories: Math.round(calories),
    time: mealForm.time,
  }
  const existingIndex = data.extras[dayKey.value].findIndex((extra) => extra.id === editingExtraId.value)
  if (existingIndex >= 0) data.extras[dayKey.value][existingIndex] = item
  else data.extras[dayKey.value].push(item)
  addFoodOpen.value = false
}

function deleteExtra(id) {
  data.extras[dayKey.value] = extraFoods.value.filter((item) => item.id !== id)
}

function saveSettings() {
  data.profile.age = Number(editingSettings.age)
  data.profile.weight = Number(editingSettings.weight)
  data.profile.height = Number(editingSettings.height)
  data.profile.goalWeight = Number(editingSettings.goalWeight)
  data.profile.activity = editingSettings.activity
  data.profile.medicalNotes = editingSettings.medicalNotes.trim()
  data.profile.coffeeCups = Number(editingSettings.coffeeCups)
  settingsOpen.value = false
}

function saveWeight() {
  const value = Number(weightForm.weight)
  if (!Number.isFinite(value) || value < 30 || value > 300) return
  const existing = data.weights.findIndex((entry) => entry.date === weightForm.date)
  if (existing >= 0) data.weights[existing] = { date: weightForm.date, weight: value }
  else data.weights.push({ date: weightForm.date, weight: value })
  data.weights.sort((a, b) => a.date.localeCompare(b.date))
  data.profile.weight = value
  weightForm.weight = ''
}

function exportData() {
  const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'diieta-app-backup.json'
  link.click()
  URL.revokeObjectURL(url)
}

async function importData(event) {
  const file = event.target.files?.[0]
  if (!file) return
  try {
    const imported = JSON.parse(await file.text())
    if (!imported.profile || !Array.isArray(imported.weights) || typeof imported.meals !== 'object') {
      throw new Error('Файл не схожий на резервну копію Дієта-Апп.')
    }
    if (!window.confirm('Імпорт замінить поточні дані. Продовжити?')) return
    const importedProfile = { ...imported.profile }
    delete importedProfile.foodDataApiKey
    Object.assign(data, {
      ...blankData(),
      ...imported,
      profile: { ...blankData().profile, ...importedProfile },
    })
    importMessage.value = 'Дані успішно відновлено.'
  } catch (error) {
    importMessage.value = error instanceof SyntaxError ? 'Не вдалося прочитати JSON-файл.' : error.message
  } finally {
    event.target.value = ''
  }
}

function calorieSummary(meal) {
  const ratio = portionFor(meal.id)
  return ratio ? Math.round(meal.calories * ratio) : meal.calories
}
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <a class="brand" href="#" @click.prevent="goToToday">
        <span class="brand-mark">🌿</span>
        <span>Дієта-Апп</span>
      </a>
      <div class="top-actions">
        <span v-if="currentWeight" class="weight-pill">⚖️ {{ currentWeight }} кг</span>
        <button class="icon-button" type="button" aria-label="Налаштування" @click="openSettings">⚙️</button>
      </div>
    </header>

    <main>
      <section v-if="activeTab === 'today'" class="today-view">
        <div class="day-heading">
          <div>
            <p class="eyebrow">ТВІЙ ПЛАН ХАРЧУВАННЯ</p>
            <h1>{{ formattedDate }}</h1>
          </div>
          <div class="day-arrows">
            <button type="button" aria-label="Попередній день" :disabled="dayNumber <= 1" @click="shiftDay(-1)">‹</button>
            <button type="button" aria-label="Наступний день" :disabled="dayNumber >= 31" @click="shiftDay(1)">›</button>
          </div>
        </div>

        <section class="calorie-card" aria-label="Підрахунок калорій">
          <div class="calorie-card-heading">
            <div>
              <span class="small-label">Добова ціль</span>
              <strong>{{ dailyTarget }} <small>ккал</small></strong>
            </div>
            <div class="consumed-number">
              <span class="small-label">Спожито</span>
              <strong>{{ consumed }} <small>ккал</small></strong>
            </div>
          </div>
          <div class="progress-track"><span :style="{ width: `${progressWidth}%` }"></span></div>
          <div class="calorie-footer">
            <span v-if="overage" class="overage">Перевищення: {{ overage }} ккал</span>
            <span v-else>Залишилося: <b>{{ remaining }} ккал</b></span>
            <span>{{ progressWidth }}%</span>
          </div>
          <p v-if="overage" class="gentle-note">Сьогодні ти спожила на {{ overage }} ккал більше за план. Нічого страшного — завтра просто продовжуй звичайний режим.</p>
          <p v-else class="target-note">Орієнтир розрахований за твоїми даними та рівнем активності.</p>
        </section>

        <div v-if="!isProgramDate" class="notice-card">
          <span>📅</span>
          <p>План розрахований на 1–31 грудня 2026 року. Зараз показано перший день програми.</p>
        </div>

        <section class="menu-section">
          <div class="section-heading">
            <div>
              <p class="eyebrow">БАЛАНС ІЗ ТУРБОТОЮ ПРО СЕБЕ</p>
              <h2>Меню на день</h2>
            </div>
            <span class="meal-count">5 прийомів</span>
          </div>

          <article v-for="meal in activeMeals" :key="meal.id" class="meal-card" :class="{ 'meal-eaten': portionFor(meal.id) }">
            <div class="meal-main">
              <div class="meal-icon">{{ meal.icon }}</div>
              <div class="meal-content">
                <div class="meal-title-row">
                  <span class="meal-time">{{ meal.time }}</span>
                  <span class="meal-kind">{{ meal.label }}</span>
                </div>
                <h3>{{ meal.title }}</h3>
                <p class="ingredients">{{ meal.ingredients }}</p>
                <p class="meal-method"><b>Як приготувати:</b> {{ meal.instructions }}</p>
                <div class="meal-bottom">
                  <strong class="meal-kcal">{{ calorieSummary(meal) }} <small>ккал</small><span v-if="portionFor(meal.id) && portionFor(meal.id) < 1"> · {{ Math.round(portionFor(meal.id) * 100) }}% порції</span></strong>
                  <select
                    class="portion-select"
                    :aria-label="`Розмір порції: ${meal.title}`"
                    :value="portionFor(meal.id)"
                    @change="setPortion(meal, $event.target.value)"
                  >
                    <option value="0">Не їла</option>
                    <option value="0.25">¼ порції</option>
                    <option value="0.5">½ порції</option>
                    <option value="0.75">¾ порції</option>
                    <option value="1">Повна порція</option>
                  </select>
                </div>
                <div class="meal-actions">
                  <button class="text-button ingredient-edit-button" type="button" @click="openIngredientEditor(meal)">✎ Склад страви</button>
                  <button class="text-button" type="button" @click="openAlternatives(meal)">↻ Змінити страву</button>
                  <button class="eat-button" type="button" :aria-pressed="Boolean(portionFor(meal.id))" @click="toggleMeal(meal)">
                    {{ portionFor(meal.id) ? '✓ З’їла' : '○ З’їла' }}
                  </button>
                </div>
              </div>
            </div>
          </article>
        </section>

        <button class="add-food-button" type="button" @click="openAddFood()">＋ Додати їжу</button>

        <section v-if="extraFoods.length" class="extras-section">
          <div class="section-heading"><h2>Додано сьогодні</h2></div>
          <article v-for="item in extraFoods" :key="item.id" class="extra-card">
            <div><span class="extra-time">{{ item.time }}</span><strong>{{ item.name }}</strong><small v-if="item.quantity">{{ item.quantity }}</small></div>
            <strong>{{ item.calories }} ккал</strong>
            <div class="extra-actions">
              <button type="button" :aria-label="`Редагувати ${item.name}`" @click="openAddFood(item)">Змінити</button>
              <button type="button" :aria-label="`Видалити ${item.name}`" @click="deleteExtra(item.id)">Видалити</button>
            </div>
          </article>
        </section>

        <div class="two-notes">
          <section class="soft-card">
            <span class="note-icon">✨</span>
            <div><p class="eyebrow">НЕВЕЛИКА ПРИЄМНІСТЬ</p><h3>Маленька радість дня</h3><p>{{ joy }}</p></div>
          </section>
          <section class="soft-card tip-card">
            <span class="note-icon">💡</span>
            <div><p class="eyebrow">ДОБРОЗИЧЛИВА ПОРАДА</p><h3>Сьогодні для тебе</h3><p>{{ tip }}</p></div>
          </section>
        </div>

        <section class="drink-card">
          <div><span class="note-icon">☕</span><div><h3>Напої без суворих правил</h3><p>Кава — до {{ profile.coffeeCups }} чашок на день, молоко врахуй у калоріях. Чай без цукру не додає калорій. Кефір зручно пити як перекус.</p></div></div>
          <p class="drink-water">Воду пий за спрагою, якщо лікар не встановив інших рекомендацій.</p>
        </section>
      </section>

      <section v-else-if="activeTab === 'calendar'" class="page-view">
        <div class="page-heading"><p class="eyebrow">1—31 ГРУДНЯ 2026</p><h1>Календар меню</h1><p>Обери день, щоб побачити меню та записи.</p></div>
        <div class="calendar-card">
          <div class="calendar-weekdays"><span v-for="label in weekdayLabels" :key="label">{{ label }}</span></div>
          <div class="calendar-grid">
            <span v-for="blank in calendarOffset" :key="`blank-${blank}`" class="calendar-blank"></span>
            <button
              v-for="day in calendarDays"
              :key="day"
              class="calendar-day"
              :class="{ selected: selectedDate === `2026-12-${String(day).padStart(2, '0')}`, past: dayStatus(day) === 'Минув' || dayStatus(day) === 'Є записи', current: dayStatus(day) === 'Сьогодні' }"
              :aria-label="`${day} грудня: ${dayStatus(day)}`"
              @click="selectDay(day)"
            >
              <span>{{ day }}</span>
              <i v-if="dayStatus(day) === 'Є записи' || dayStatus(day) === 'Сьогодні'"></i>
            </button>
          </div>
          <div class="calendar-legend"><span><i class="legend-dot done-dot"></i>Минув / є записи</span><span><i class="legend-dot"></i>Попереду</span></div>
        </div>
        <div class="calendar-selected"><span>Обрано</span><strong>{{ formattedDate }}</strong><button class="primary-button" @click="activeTab = 'today'">Відкрити меню</button></div>
      </section>

      <section v-else class="page-view progress-view">
        <div class="page-heading"><p class="eyebrow">М’ЯКИЙ ПОСТУП У ТВОЄМУ ТЕМПІ</p><h1>Мій прогрес</h1><p>Дивись на загальну тенденцію, а не на окремий день.</p></div>
        <div class="stat-grid">
          <article class="stat-card"><span>Початкова вага</span><strong>90 <small>кг</small></strong></article>
          <article class="stat-card"><span>Остання вага</span><strong>{{ currentWeight }} <small>кг</small></strong></article>
          <article class="stat-card"><span>Цільова вага</span><strong>{{ profile.goalWeight }} <small>кг</small></strong></article>
          <article class="stat-card"><span>Зміна від початку</span><strong>{{ weightChange > 0 ? '−' : '' }}{{ weightChange }} <small>кг</small></strong></article>
        </div>
        <section class="progress-card">
          <div class="section-heading"><div><p class="eyebrow">ЗАПИСИ ПРО ВАГУ</p><h2>Тенденція за грудень</h2></div><span class="trend-note">Вага може природно коливатися</span></div>
          <div v-if="weeklyWeight.length > 1" class="chart-wrap">
            <svg viewBox="0 0 100 100" role="img" aria-label="Графік внесених показників ваги">
              <line x1="8" y1="15" x2="92" y2="15" class="chart-gridline" />
              <line x1="8" y1="52" x2="92" y2="52" class="chart-gridline" />
              <line x1="8" y1="90" x2="92" y2="90" class="chart-gridline" />
              <polyline :points="chartPoints" class="chart-line" />
              <circle v-for="(point, index) in chartPoints.split(' ')" :key="index" :cx="point.split(',')[0]" :cy="point.split(',')[1]" r="2" class="chart-point" />
            </svg>
            <div class="chart-labels"><span>{{ weeklyWeight[0]?.date.slice(5) }}</span><span>{{ weeklyWeight.at(-1)?.date.slice(5) }}</span></div>
          </div>
          <div v-else class="empty-chart">Додай кілька зважувань протягом місяця — тут з’явиться графік тенденції.</div>
          <div class="progress-stats"><div><strong>{{ completedDays }}</strong><span>днів із позначеним меню</span></div><div><strong>{{ averageCalories || '—' }}</strong><span>середнє споживання, ккал/день</span></div></div>
        </section>
        <form class="weight-form" @submit.prevent="saveWeight">
          <h2>Додати зважування</h2>
          <p>Зважуватися достатньо один-два рази на тиждень, у схожих умовах.</p>
          <div class="weight-fields"><label>Дата<input v-model="weightForm.date" type="date" min="2026-12-01" max="2026-12-31" required /></label><label>Вага, кг<input v-model="weightForm.weight" type="number" min="30" max="300" step="0.1" placeholder="Наприклад, 89.5" required /></label><button class="primary-button" type="submit">Зберегти вагу</button></div>
        </form>
        <section class="medical-note"><span>🤍</span><p>За наявності хронічних захворювань або ліків, що впливають на апетит чи рівень цукру, узгодь зміни харчування з лікарем або дієтологом.</p></section>
      </section>
    </main>

    <nav class="bottom-nav" aria-label="Основна навігація">
      <button :class="{ active: activeTab === 'today' }" @click="activeTab = 'today'"><span>☀️</span>Сьогодні</button>
      <button :class="{ active: activeTab === 'calendar' }" @click="activeTab = 'calendar'"><span>📅</span>Календар</button>
      <button :class="{ active: activeTab === 'progress' }" @click="activeTab = 'progress'"><span>📈</span>Мій прогрес</button>
    </nav>

    <div v-if="settingsOpen" class="modal-backdrop" @click.self="settingsOpen = false">
      <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div class="modal-heading"><div><p class="eyebrow">ПЕРСОНАЛЬНІ ПАРАМЕТРИ</p><h2 id="settings-title">Налаштування</h2></div><button class="icon-button" aria-label="Закрити" @click="settingsOpen = false">×</button></div>
        <form class="settings-form" @submit.prevent="saveSettings">
          <div class="form-grid">
            <label>Вік, років<input v-model.number="editingSettings.age" type="number" min="18" max="110" required /></label>
            <label>Вага, кг<input v-model.number="editingSettings.weight" type="number" min="30" max="300" step="0.1" required /></label>
            <label>Зріст, см<input v-model.number="editingSettings.height" type="number" min="100" max="230" required /></label>
            <label>Цільова вага, кг<input v-model.number="editingSettings.goalWeight" type="number" min="30" max="300" step="0.1" required /></label>
          </div>
          <label>Рівень активності
            <select v-model="editingSettings.activity">
              <option value="low">Невисокий — переважно сидячий день</option>
              <option value="light">Легкий — прогулянки або легка активність</option>
              <option value="moderate">Помірний — регулярна активність</option>
            </select>
          </label>
          <label>Медичні обмеження або примітки (необов’язково)<textarea v-model="editingSettings.medicalNotes" rows="3" placeholder="За бажанням, для нагадування собі"></textarea></label>
          <label>Кава, чашок на день<input v-model.number="editingSettings.coffeeCups" type="number" min="0" max="8" /></label>
          <div class="target-preview"><span>Орієнтовна добова ціль</span><strong>{{ dailyTarget }} ккал</strong><small>За формулою Mifflin–St Jeor з помірним дефіцитом. Не нижче 1200 ккал; не є медичною рекомендацією.</small></div>
          <p class="medical-note compact">За діабету, хвороб нирок, серця чи жовчного міхура, а також під час прийому відповідних ліків узгодь план із фахівцем.</p>
          <button class="primary-button full-button" type="submit">Зберегти налаштування</button>
          <div class="backup-actions"><button type="button" class="text-button" @click="exportData">⬇ Експорт резервної копії</button><button type="button" class="text-button" @click="importInput?.click()">⬆ Імпорт даних</button><input ref="importInput" class="visually-hidden" type="file" accept="application/json,.json" @change="importData" /></div>
          <p v-if="importMessage" class="import-message" role="status">{{ importMessage }}</p>
        </form>
      </section>
    </div>

    <div v-if="addFoodOpen" class="modal-backdrop" @click.self="addFoodOpen = false">
      <section class="modal-card narrow-modal" role="dialog" aria-modal="true" aria-labelledby="food-title">
        <div class="modal-heading"><div><p class="eyebrow">ДОДАТКОВИЙ ЗАПИС</p><h2 id="food-title">{{ editingExtraId ? 'Змінити їжу' : 'Додати їжу' }}</h2></div><button class="icon-button" aria-label="Закрити" @click="addFoodOpen = false">×</button></div>
        <form class="settings-form" @submit.prevent="saveExtra">
          <label>Назва страви або продукту<input v-model="mealForm.name" type="text" maxlength="80" placeholder="Наприклад, бутерброд із сиром" /></label>
          <label>Кількість (необов’язково)<input v-model="mealForm.quantity" type="text" maxlength="40" placeholder="1 порція або 150 г" /></label>
          <label>Калорійність, ккал<input v-model="mealForm.calories" type="number" min="0" max="5000" step="1" required /></label>
          <label>Час<input v-model="mealForm.time" type="time" required /></label>
          <p class="target-preview">Якщо не знаєш назву чи склад, залиш назву порожньою та внеси лише калорії.</p>
          <button class="primary-button full-button" type="submit">{{ editingExtraId ? 'Зберегти зміни' : 'Додати до дня' }}</button>
        </form>
      </section>
    </div>

    <div v-if="alternativesFor" class="modal-backdrop" @click.self="alternativesFor = null">
      <section class="modal-card narrow-modal" role="dialog" aria-modal="true" aria-labelledby="alternatives-title">
        <div class="modal-heading"><div><p class="eyebrow">ПРОСТА ЗАМІНА</p><h2 id="alternatives-title">Обери іншу страву</h2></div><button class="icon-button" aria-label="Закрити" @click="alternativesFor = null">×</button></div>
        <p class="modal-intro">Заміна автоматично оновить калорійність запланованої страви.</p>
        <button v-for="alternative in alternativesFor.alternatives" :key="alternative.id" class="alternative-choice" @click="chooseAlternative(alternative)">
          <span><strong>{{ alternative.title }}</strong><small>{{ alternative.ingredients }}</small><small>{{ alternative.instructions }}</small></span><b>≈ {{ alternative.calories }} ккал</b>
        </button>
        <button class="secondary-button full-button" @click="alternativesFor = null">Залишити початкову страву</button>
      </section>
    </div>

    <div v-if="ingredientEditor" class="modal-backdrop" @click.self="closeIngredientEditor">
      <section class="modal-card ingredient-modal" role="dialog" aria-modal="true" aria-labelledby="ingredient-title">
        <div class="modal-heading">
          <div><p class="eyebrow">РЕДАГУВАННЯ РЕЦЕПТА</p><h2 id="ingredient-title">Склад страви</h2></div>
          <button class="icon-button" aria-label="Закрити" @click="closeIngredientEditor">×</button>
        </div>
        <label class="recipe-title-field">Назва страви<input v-model="ingredientEditor.title" maxlength="100" /></label>
        <p class="ingredient-help">Зміни назву інгредієнта, грами або його калорійність; непотрібні складники можна видалити. Якщо змінюєш склад, поправ назву страви вище.</p>
        <div class="ingredient-list">
          <article v-for="item in ingredientEditor.items" :key="item.id" class="ingredient-row">
            <label class="ingredient-field">Інгредієнт<input v-model.trim="item.name" type="text" maxlength="80" /></label>
            <label class="ingredient-field">Грами<input v-model.number="item.grams" type="number" min="0" max="5000" step="1" /></label>
            <label class="ingredient-field">Ккал / 100 г<input v-model.number="item.caloriesPer100" type="number" min="0" max="900" step="1" /></label>
            <strong class="ingredient-row-calories">{{ Math.round(Number(item.grams || 0) * Number(item.caloriesPer100 || 0) / 100) }} ккал у страві</strong>
            <div class="ingredient-row-actions">
              <button type="button" class="remove-ingredient" @click="removeIngredient(index)">Видалити інгредієнт</button>
            </div>
          </article>
          <p v-if="!ingredientEditor.items.length" class="empty-ingredients">У рецепті поки немає інгредієнтів. Додай їх нижче.</p>
        </div>
        <form class="ingredient-add-form" @submit.prevent="addIngredient">
          <h3>Додати інгредієнт</h3>
          <p>Вкажи калорійність на 100 г із пакування або довідника продуктів.</p>
          <label>Назва<input v-model.trim="newIngredient.name" type="text" maxlength="80" placeholder="Наприклад, родзинки" @blur="suggestIngredientCalories" required /></label>
          <div class="ingredient-add-fields">
            <label>Кількість, г<input v-model.number="newIngredient.grams" type="number" min="1" max="5000" step="1" required /></label>
            <label>Ккал на 100 г<input v-model.number="newIngredient.caloriesPer100" type="number" min="0" max="900" step="1" placeholder="Наприклад, 299" required /></label>
          </div>
          <button class="secondary-button" type="submit">＋ Додати до страви</button>
          <p v-if="ingredientFormError" class="ingredient-form-error" role="alert">{{ ingredientFormError }}</p>
        </form>
        <div class="ingredient-total"><span>Орієнтовна калорійність страви</span><strong>{{ ingredientCalories }} ккал</strong></div>
        <div class="ingredient-modal-actions">
          <button class="secondary-button" type="button" @click="closeIngredientEditor">Скасувати</button>
          <button class="primary-button" type="button" @click="saveIngredientEdits">Зберегти зміни</button>
        </div>
      </section>
    </div>
    <footer class="app-footer">Калорійність орієнтовна. Їжа — турбота, не привід для провини.</footer>
  </div>
</template>
