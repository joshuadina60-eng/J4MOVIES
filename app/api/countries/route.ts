import { handleRouteError, jsonResponse } from '@/lib/api'
import { getCountries } from '@/lib/tmdb'
import type { CountriesResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const countries = await getCountries()
    const body: CountriesResponse = { data: countries }
    return jsonResponse(body, {
      cacheControl: 'public, s-maxage=86400, stale-while-revalidate=86400',
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
