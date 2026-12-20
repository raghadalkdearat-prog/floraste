using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Nop.Core;
using Nop.Core.Domain.Catalog;
using Nop.Core.Domain.Orders;
using Nop.Core.Http;
using Nop.Services.Catalog;
using Nop.Services.Localization;
using Nop.Services.Media;
using Nop.Services.Seo;
using Nop.Web.Factories;
using Nop.Web.Models.Catalog;

namespace Nop.Web.Controllers;

public class BatlaController(IProductService products, IStoreContext storeContext, IUrlRecordService urls, ILocalizationService localization, IPictureService pictures, ICategoryService categories, IProductModelFactory productModels) : BasePublicController
{
    [HttpGet("shop", Name = "FloreaShop")]
    public async Task<IActionResult> Shop(int? categoryId, string color)
    {
        var store = await storeContext.GetCurrentStoreAsync();
        var categoryList = (await categories.GetAllCategoriesAsync(store.Id))
            .Where(category => category.ParentCategoryId == 0)
            .ToList();

        if (categoryId.HasValue && !categoryList.Any(category => category.Id == categoryId.Value))
            return NotFound();

        color = color?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(color) && !ColorWords.Any(entry => entry.Color == color))
            return NotFound();

        var filters = new List<FloreaShopModel.CategoryFilter>();
        foreach (var category in categoryList)
        {
            var name = await localization.GetLocalizedAsync(category, item => item.Name);
            filters.Add(new FloreaShopModel.CategoryFilter(category.Id, name));
        }

        var catalog = await products.SearchProductsAsync(storeId: store.Id,
            categoryIds: categoryId.HasValue ? new List<int> { categoryId.Value } : null,
            visibleIndividuallyOnly: true, orderBy: ProductSortingEnum.Position);
        IEnumerable<Product> filteredCatalog = catalog;

        if (!string.IsNullOrEmpty(color))
        {
            var matching = new List<Product>();
            foreach (var product in catalog)
            {
                var name = await localization.GetLocalizedAsync(product, item => item.Name);
                var description = await localization.GetLocalizedAsync(product, item => item.ShortDescription);
                if (MatchesColor(product, name, description, color))
                    matching.Add(product);
            }
            filteredCatalog = matching;
        }

        return View(new FloreaShopModel
        {
            CategoryId = categoryId,
            Color = color,
            Categories = filters,
            Products = (await productModels.PrepareProductOverviewModelsAsync(filteredCatalog)).ToList()
        });
    }

    [HttpGet("batla/suggest")]
    public async Task<IActionResult> Suggest(string request, decimal? budget, int? category = null, bool browse = false, bool cheapest = false, bool visual = false, bool all = false)
    {
        if ((!visual && string.IsNullOrWhiteSpace(request)) || request?.Length > 300 || budget is <= 0 || category is < 1 or > 4)
            return BadRequest();

        var store = await storeContext.GetCurrentStoreAsync();
        var catalog = await products.SearchProductsAsync(storeId: store.Id,
            visibleIndividuallyOnly: true);
        var candidates = catalog.Where(product =>
            (category is null || (product.Sku?.StartsWith($"BATLA-{category}-", StringComparison.OrdinalIgnoreCase) == true)) &&
            (product.ManageInventoryMethod != ManageInventoryMethod.ManageStock || product.StockQuantity > 0 || product.BackorderMode != BackorderMode.NoBackorders) && !product.DisableBuyButton &&
            product.AvailableStartDateTimeUtc.GetValueOrDefault(DateTime.MinValue) <= DateTime.UtcNow &&
            product.AvailableEndDateTimeUtc.GetValueOrDefault(DateTime.MaxValue) >= DateTime.UtcNow)
            .ToList();

        var localizedCandidates = new List<(Product Product, string Name, string Description, HashSet<string> Terms)>();
        foreach (var product in candidates)
        {
            var name = await localization.GetLocalizedAsync(product, x => x.Name);
            var description = await localization.GetLocalizedAsync(product, x => x.ShortDescription);
            localizedCandidates.Add((product, name, description, Tokenize($"{name} {description} {product.Name} {product.ShortDescription}")));
        }

        var query = Tokenize(request ?? string.Empty);
        var requestedColor = visual ? null : DetectColor(request ?? string.Empty);
        var weights = query.ToDictionary(term => term,
            term => Math.Log(1d + (double)localizedCandidates.Count / (1 + localizedCandidates.Count(item => item.Terms.Contains(term)))));
        var matches = localizedCandidates
            .Where(item => (visual || browse || item.Terms.Overlaps(query)) &&
                (requestedColor is null || MatchesColor(item.Product, item.Name, item.Description, requestedColor)))
            .ToList();
        var pricing = (await productModels.PrepareProductOverviewModelsAsync(matches.Select(item => item.Product),
            preparePictureModel: false)).ToDictionary(model => model.Id, model => model.ProductPrice);
        var withPrices = matches.Where(item => pricing[item.Product.Id].PriceValue is decimal price &&
            (!budget.HasValue || price <= budget.Value));
        var ranked = cheapest
            ? withPrices.OrderBy(item => pricing[item.Product.Id].PriceValue).ThenBy(item => item.Product.Id)
            : withPrices.OrderByDescending(item => item.Terms.Where(weights.ContainsKey).Sum(term => weights[term]))
                .ThenBy(item => pricing[item.Product.Id].PriceValue);

        var results = new List<object>();
        foreach (var (product, name, description, _) in ranked.Take(visual ? 100 : cheapest ? 1 : all && category.HasValue ? matches.Count : 3))
        {
            var slug = await urls.GetSeNameAsync(product);
            if (string.IsNullOrEmpty(slug))
                continue;

            var productPrice = pricing[product.Id];
            var picture = (await pictures.GetPicturesByProductIdAsync(product.Id, 1)).FirstOrDefault();
            var (imageUrl, _) = await pictures.GetPictureUrlAsync(picture, 180, showDefaultPicture: !visual);
            var cartUrl = productPrice.DisableBuyButton ? null : Url.RouteUrl(NopRouteNames.Ajax.ADD_PRODUCT_TO_CART_CATALOG,
                new { productId = product.Id, shoppingCartTypeId = (int)ShoppingCartType.ShoppingCart, quantity = 1, forceredirection = productPrice.ForceRedirectionAfterAddingToCart });
            var wishlistUrl = productPrice.DisableWishlistButton ? null : Url.RouteUrl(NopRouteNames.Ajax.ADD_PRODUCT_TO_CART_CATALOG,
                new { productId = product.Id, shoppingCartTypeId = (int)ShoppingCartType.Wishlist, quantity = 1 });
            results.Add(new { name, price = productPrice.PriceValue, formattedPrice = productPrice.Price, description, imageUrl, url = Url.Content($"~/{slug}"), cartUrl, wishlistUrl });
        }

        return Json(results);
    }

    private static HashSet<string> Tokenize(string value)
    {
        var normalized = Regex.Replace(value, "[ـً-ْ]", string.Empty)
            .Replace('أ', 'ا').Replace('إ', 'ا').Replace('آ', 'ا').Replace('ى', 'ي');
        return Regex.Matches(normalized, @"\p{L}{3,}")
            .Select(match => match.Value.StartsWith("ال") ? match.Value[2..] : match.Value)
            .Where(term => term.Length >= 3)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    private static readonly (string Color, string Words)[] ColorWords =
    [
        ("red", "احمر|حمراء|حمرا|عنابي|red|burgundy|maroon"),
        ("white", "ابيض|بيضاء|بيضا|white"),
        ("pink", "وردي|ورديه|زهري|زهريه|pink|blush"),
        ("yellow", "اصفر|صفراء|صفرا|yellow"),
        ("orange", "برتقالي|برتقاليه|orange"),
        ("purple", "بنفسجي|بنفسجيه|ارجواني|purple|violet|lavender|lilac"),
        ("blue", "ازرق|زرقاء|زرقا|blue"),
        ("green", "اخضر|خضراء|خضرا|green|sage"),
        ("black", "اسود|سوداء|سودا|black"),
        ("ivory", "عاجي|عاجيه|ivory"),
        ("beige", "بيج|beige|cream|كريمي|كريميه"),
        ("gold", "ذهبي|ذهبيه|gold|golden"),
        ("gray", "رمادي|رماديه|رصاصي|gray|grey"),
        ("brown", "بني|بنيه|brown")
    ];

    private static string NormalizeColorText(string value) =>
        Regex.Replace(value, "[ـً-ْ]", string.Empty)
            .Replace('أ', 'ا').Replace('إ', 'ا').Replace('آ', 'ا')
            .Replace('ى', 'ي').Replace('ة', 'ه');

    private static bool HasColor(string text, string words) =>
        Regex.IsMatch(NormalizeColorText(text), $@"(?<!\p{{L}})(?:ال)?(?:{words})(?!\p{{L}})",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static string DetectColor(string request) =>
        ColorWords.FirstOrDefault(color => HasColor(request, color.Words)).Color;

    private static bool MatchesColor(Product product, string name, string description, string color)
    {
        // Wrapping and ribbon colors do not describe the flowers or the planter itself.
        var flowerDescription = Regex.Replace(description ?? string.Empty,
            @"(?:بتغليف|تغليف|بغلاف|مع ربطة|ربطة|شريط|ورق|wrapping|ribbon|paper).*$",
            string.Empty, RegexOptions.IgnoreCase | RegexOptions.Singleline);
        var isFloralGift = product.Sku?.StartsWith("BATLA-2-", StringComparison.OrdinalIgnoreCase) == true;
        var searchable = isFloralGift ? flowerDescription : $"{name} {product.Name} {flowerDescription} {product.ShortDescription}";
        if (!isFloralGift)
            searchable = Regex.Replace(searchable,
                @"(?:بتغليف|تغليف|بغلاف|مع ربطة|ربطة|شريط|ورق|wrapping|ribbon|paper).*$",
                string.Empty, RegexOptions.IgnoreCase | RegexOptions.Singleline);
        var words = ColorWords.First(entry => entry.Color == color).Words;
        return HasColor(searchable, words);
    }
}






