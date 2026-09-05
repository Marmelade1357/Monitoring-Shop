/** Display totals of composite products include other rows. Only direct entries add up without overlap. */
export function directDays(item: {
  isComputed?: boolean;
  dayQuantities: number[];
  ownDayQuantities?: number[];
}): number[] {
  return item.ownDayQuantities ?? (item.isComputed ? item.dayQuantities.map(() => 0) : item.dayQuantities);
}

export function directTotal(item: {
  isComputed?: boolean;
  dayQuantities: number[];
  ownDayQuantities?: number[];
}): number {
  return directDays(item).reduce((a, b) => a + b, 0);
}
