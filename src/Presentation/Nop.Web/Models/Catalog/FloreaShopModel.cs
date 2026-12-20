namespace Nop.Web.Models.Catalog;

public class FloreaShopModel
{
    public record CategoryFilter(int Id, string Name);

    public int? CategoryId { get; init; }

    public string Color { get; init; }

    public IList<CategoryFilter> Categories { get; init; } = new List<CategoryFilter>();

    public IList<ProductOverviewModel> Products { get; init; } = new List<ProductOverviewModel>();
}
