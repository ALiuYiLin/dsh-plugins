::: react
import React, { useState } from 'react'

function FixtureCounter() {
  const [value, setValue] = useState(0)
  return (
    <button type="button" onClick={() => setValue(value + 1)}>
      fixture clicks: {value}
    </button>
  )
}

export default FixtureCounter
:::
