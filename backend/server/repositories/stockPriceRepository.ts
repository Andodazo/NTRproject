export const stockPriceRepository = {
  async getLatestStockPrice(scenarioId: string) {
    return { scenarioId, price: 1500 };
  }
};

//宇野が作ったものと置き換わる