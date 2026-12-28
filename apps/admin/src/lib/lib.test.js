import MockAdapter from 'axios-mock-adapter'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from './api'
import { toCsv } from './csv'
import { money, slugify } from './format'
import { niceTicks, periodsBetween } from './periods'
import { photo } from './photo'
import { describeErrors, rowsForColour, toBody, toForm } from './productForm'
import { arrange, moveTo } from './cardOrder'
import { orderSteps } from './orderStatus'

describe('spreadsheet export', () => {
  it('quotes commas and stops text from running as a formula', () => {
    expect(toCsv([['a,b', 'say "hi"', '=HYPERLINK("x")', -5, null]])).toBe('"a,b","say ""hi""","\'=HYPERLINK(""x"")",-5,')
  })
})

describe('formats', () => {
  it('writes rupees the Indian way, with paise only when there are some', () => {
    expect(money('123456.00')).toBe('₹1,23,456')
    expect(money('263.42')).toBe('₹263.42')
  })
  it('makes an address the server accepts', () => {
    expect(slugify("Women's Piqué Polo – Navy ")).toBe('womens-pique-polo-navy')
  })
  it('asks Cloudinary for a small photo and leaves others alone', () => {
    expect(photo('https://res.cloudinary.com/x/image/upload/v12/eco/a.jpg', 160)).toBe(
      'https://res.cloudinary.com/x/image/upload/f_auto,q_auto,c_limit,w_160/v12/eco/a.jpg',
    )
    expect(photo('http://localhost:5050/media/a.webp', 160)).toBe('http://localhost:5050/media/a.webp')
  })
})

describe('chart periods', () => {
  it('fills in days and months without sales', () => {
    expect(periodsBetween('2026-12-30', '2027-01-02', 'day')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
    expect(periodsBetween('2026-11-20', '2027-01-02', 'month')).toEqual(['2026-11', '2026-12', '2027-01'])
  })
  it('picks round steps that cover the top value', () => {
    expect(niceTicks(58304)).toEqual([0, 20000, 40000, 60000])
    expect(niceTicks(0)).toEqual([0, 1])
  })
})

describe('product form', () => {
  const product = {
    name: 'Shirt',
    category: { id: 'c1' },
    isActive: true,
    isFeatured: false,
    images: [{ id: 'i1', url: 'https://img/1.jpg', colorName: null }],
    variants: [
      {
        id: 'v1',
        sku: 'S-M',
        size: 'M',
        sizeSystem: 'ALPHA',
        colorName: 'Sea',
        colorFamily: 'blue',
        price: '500.00',
        compareAtPrice: null,
        stock: 4,
        isActive: true,
      },
    ],
  }

  it('sends the stock the admin saw, so a sale meanwhile is noticed', () => {
    const form = toForm(product)
    form.variants[0].stock = '10'
    expect(toBody(form, false).variants[0]).toEqual({
      id: 'v1',
      sku: 'S-M',
      size: 'M',
      sizeSystem: 'ALPHA',
      colorName: 'Sea',
      colorFamily: 'blue',
      price: 500,
      stock: 10,
      previousStock: 4,
      isActive: true,
    })
    expect(toBody(form, false).images).toEqual([{ id: 'i1', colorName: null }])
  })
  it('works out the filter colour again when a colour is renamed', () => {
    const form = toForm(product)
    form.variants[0].colorName = 'Rust'
    expect(toBody(form, false).variants[0]).not.toHaveProperty('colorFamily')
  })
  it('adds a row per size and leaves out empty details for a new product', () => {
    const rows = rowsForColour('Linen Shirt', {
      colorName: 'Sky Blue',
      sizes: 'S, M,',
      sizeSystem: '',
      price: '999',
      compareAtPrice: '',
      stock: '5',
    })
    expect(rows.map((r) => r.sku)).toEqual(['LINEN-SHIRT-SKY-BLUE-S', 'LINEN-SHIRT-SKY-BLUE-M'])
    const body = toBody(
      {
        ...toForm(null),
        name: 'Linen Shirt',
        categoryId: 'c1',
        variants: rows,
      },
      true,
    )
    expect(body).toMatchObject({
      slug: 'linen-shirt',
      brand: 'Eco',
      isActive: true,
    })
    expect(body).not.toHaveProperty('fabric')
    expect(body.variants[0]).toEqual({
      sku: 'LINEN-SHIRT-SKY-BLUE-S',
      size: 'S',
      colorName: 'Sky Blue',
      price: 999,
      stock: 5,
    })
  })
  it('says which row is wrong', () => {
    expect(describeErrors([{ field: 'variants.1.compareAtPrice', message: 'Too low' }])).toEqual([
      'Size row 2, MRP: Too low',
    ])
  })
})

describe('dashboard cards', () => {
  it('keeps a saved order when cards come and go', () => {
    expect(arrange(null, ['a', 'b'])).toEqual(['a', 'b'])
    expect(arrange(['c', 'gone', 'a', 'a'], ['a', 'b', 'c'])).toEqual(['c', 'b', 'a'])
  })
  it('moves a card and stays within the list', () => {
    expect(moveTo(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a'])
    expect(moveTo(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(moveTo(['a', 'b', 'c'], 'c', 9)).toEqual(['a', 'b', 'c'])
  })
})

describe('order steps', () => {
  const states = (status, payments = [{ status: 'PAID' }]) =>
    orderSteps({ status, payments }).map((s) => `${s.id} ${s.state}`)
  it('shows what is done and what is next', () => {
    expect(states('PENDING', [])).toEqual([
      'PLACED done',
      'CONFIRMED next',
      'PACKED later',
      'SHIPPED later',
      'DELIVERED later',
    ])
    expect(states('SHIPPED').slice(-2)).toEqual(['SHIPPED done', 'DELIVERED next'])
    expect(states('CANCELLED', [])).toEqual(['PLACED done', 'CANCELLED stopped'])
    expect(states('RETURNED').at(-1)).toBe('RETURNED stopped')
  })
})

describe('a server that was asleep', () => {
  let server
  beforeEach(() => {
    vi.useFakeTimers()
    server = new MockAdapter(api)
  })
  afterEach(() => {
    server.restore()
    vi.useRealTimers()
  })
  // Render's words for it, as plain text.
  const refused = [429, 'Too Many Requests\n', { 'content-type': 'text/plain; charset=utf-8' }]

  it('is asked again after a pause, whatever was sent', async () => {
    server
      .onGet('/auth/me')
      .replyOnce(...refused)
      .onGet('/auth/me')
      .reply(200, { data: 'me' })
    server
      .onPost('/auth/login')
      .replyOnce(...refused)
      .onPost('/auth/login')
      .reply(200, { data: 'in' })
    const answers = Promise.all([api.get('/auth/me'), api.post('/auth/login', {})])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(await answers).toEqual(['me', 'in'])
  })

  it('is given up after a good minute, with words that fit', async () => {
    server.onGet('/auth/me').reply(...refused)
    const answer = api.get('/auth/me').catch((error) => error)
    await vi.advanceTimersByTimeAsync(70_000)
    expect((await answer).message).toBe('The server is not ready yet. Try again in a minute.')
    expect(server.history.get).toHaveLength(6)
  })

  it('may leave a request waiting: reading is tried again, a change is not', async () => {
    server.onGet('/auth/me').timeoutOnce().onGet('/auth/me').reply(200, { data: 'me' })
    server.onPost('/orders').timeout()
    const answers = Promise.all([api.get('/auth/me'), api.post('/orders', {}).catch((error) => error.message)])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(await answers).toEqual(['me', 'The server took too long to answer. Try again.'])
    expect(server.history.post).toHaveLength(1)
  })

  // As seen on the live site: refused, then ended by Netlify after 26 seconds, then awake.
  it('can take longer than Netlify waits: reading is tried again, a change is not', async () => {
    const ended = [504, '<HTML>Inactivity Timeout</HTML>', { 'content-type': 'text/html' }]
    server
      .onGet('/auth/me')
      .replyOnce(...refused)
      .onGet('/auth/me')
      .replyOnce(...ended)
    server.onGet('/auth/me').reply(200, { data: 'me' })
    server.onPost('/orders').reply(...ended)
    const answers = Promise.all([api.get('/auth/me'), api.post('/orders', {}).catch((error) => error.message)])
    await vi.advanceTimersByTimeAsync(15_000)
    expect(await answers).toEqual(['me', 'The server is not ready yet. Try again in a minute.'])
    expect(server.history.post).toHaveLength(1)
  })

  it('that never answers is given up after a while', async () => {
    server
      .onGet('/auth/me')
      .reply(
        () =>
          new Promise((_, reject) =>
            setTimeout(() => reject({ code: 'ECONNABORTED', config: server.history.get.at(-1) }), 30_000),
          ),
      )
    const answer = api.get('/auth/me').catch((error) => error)
    await vi.advanceTimersByTimeAsync(110_000)
    expect((await answer).message).toBe('The server took too long to answer. Try again.')
    expect(server.history.get).toHaveLength(3)
  })
})
