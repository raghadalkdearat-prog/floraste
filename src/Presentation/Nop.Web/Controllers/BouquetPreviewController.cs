using System.Globalization;
using System.Net;

using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace Nop.Web.Controllers;

public class BouquetPreviewController(IConfiguration configuration) : BasePublicController
{
    private static readonly HttpClient Client = new() { Timeout = TimeSpan.FromMinutes(3) };
    private static readonly SemaphoreSlim GenerationSlot = new(1);
    private static DateTimeOffset _nextGeneration;

    [HttpPost("bouquet-preview/generate")]
    [ValidateAntiForgeryToken]
    [RequestSizeLimit(4194304)]
    public async Task<IActionResult> Generate([FromBody] BouquetSelection selection, CancellationToken cancellationToken)
    {
        var address = HttpContext.Connection.RemoteIpAddress;
        if (address == null || !IPAddress.IsLoopback(address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address))
            return NotFound();

        if (selection?.Flowers is not { Length: > 0 and <= 20 } || selection.Flowers.Any(flower =>
                flower == null || !ValidName(flower.Name) || flower.Count is < 1 or > 12) ||
            !ValidName(selection.Wrapping) || !ValidName(selection.Ribbon) ||
            string.IsNullOrWhiteSpace(selection.ReferenceImage) || selection.ReferenceImage.Length > 3000000)
            return BadRequest(new { code = "invalid" });

        if (!await GenerationSlot.WaitAsync(0, cancellationToken))
            return StatusCode(429, new { code = "busy" });

        try
        {
            if (DateTimeOffset.UtcNow < _nextGeneration)
                return StatusCode(429, new { code = "busy" });

            _nextGeneration = DateTimeOffset.UtcNow.AddSeconds(15);
            var flowers = string.Join(", ", selection.Flowers.Select(flower => flower.Name).Distinct(StringComparer.OrdinalIgnoreCase));
            var prompt = $"Luxury photorealistic florist photograph, one full lush bouquet of only {flowers}, " +
                $"{selection.Wrapping} wrapping and {selection.Ribbon}. " +
                "Abundant flower heads clustered closely in a balanced dome, stems tucked into paper, satin bow tied around the bouquet, " +
                "real petal texture, natural daylight, elegant ivory studio background, premium botanical product photography.";
            var checkpoint = configuration["BOUQUET_LOCAL_CHECKPOINT"] ?? "sd_xl_base_1.0.safetensors";
            const string comfy = "http://127.0.0.1:8188";
            const string imagePrefix = "data:image/png;base64,";
            if (!selection.ReferenceImage.StartsWith(imagePrefix, StringComparison.Ordinal))
                return BadRequest(new { code = "invalid" });
            byte[] referenceBytes;
            try { referenceBytes = Convert.FromBase64String(selection.ReferenceImage[imagePrefix.Length..]); }
            catch (FormatException) { return BadRequest(new { code = "invalid" }); }
            if (referenceBytes.Length is < 1000 or > 2000000 || !referenceBytes.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }))
                return BadRequest(new { code = "invalid" });
            using var upload = new MultipartFormDataContent();
            upload.Add(new ByteArrayContent(referenceBytes), "image", "floraste-reference.png");
            using var uploaded = await Client.PostAsync(comfy + "/upload/image", upload, cancellationToken);
            if (!uploaded.IsSuccessStatusCode)
                return StatusCode(502, new { code = "local_model" });
            using var uploadResult = await uploaded.Content.ReadFromJsonAsync<JsonDocument>(cancellationToken: cancellationToken);
            var referenceName = uploadResult?.RootElement.GetProperty("name").GetString();
            if (string.IsNullOrWhiteSpace(referenceName))
                return StatusCode(502, new { code = "local_model" });
            var graph = new Dictionary<string, object>
            {
                ["1"] = new { class_type = "CheckpointLoaderSimple", inputs = new { ckpt_name = checkpoint } },
                ["2"] = new { class_type = "CLIPTextEncode", inputs = new { text = prompt, clip = Link("1", 1) } },
                ["3"] = new { class_type = "CLIPTextEncode", inputs = new { text = "other flower species, wrong colors, sparse flowers, separated stems, floating flowers, disconnected bouquet, wrong wrapping, wrong ribbon, vase, hands, text, watermark, collage, illustration, painting, 3d render", clip = Link("1", 1) } },
                ["4"] = new { class_type = "LoadImage", inputs = new { image = referenceName } },
                ["8"] = new { class_type = "VAEEncode", inputs = new { pixels = Link("4", 0), vae = Link("1", 2) } },
                ["5"] = new { class_type = "KSampler", inputs = new
                {
                    model = Link("1", 0), positive = Link("2", 0), negative = Link("3", 0), latent_image = Link("8", 0),
                    seed = Random.Shared.Next(), steps = 36, cfg = 6.5, sampler_name = "dpmpp_2m", scheduler = "karras", denoise = 0.62
                } },
                ["6"] = new { class_type = "VAEDecode", inputs = new { samples = Link("5", 0), vae = Link("1", 2) } },
                ["7"] = new { class_type = "SaveImage", inputs = new { images = Link("6", 0), filename_prefix = "Floraste" } }
            };

            using var submitted = await Client.PostAsJsonAsync(comfy + "/prompt", new { prompt = graph }, cancellationToken);
            if (!submitted.IsSuccessStatusCode)
                return StatusCode(502, new { code = "local_model" });

            using var job = await submitted.Content.ReadFromJsonAsync<JsonDocument>(cancellationToken: cancellationToken);
            var id = job?.RootElement.GetProperty("prompt_id").GetString();
            if (!Guid.TryParse(id, out _))
                return StatusCode(502, new { code = "local_model" });

            for (var attempt = 0; attempt < 110; attempt++)
            {
                await Task.Delay(1000, cancellationToken);
                using var history = await Client.GetFromJsonAsync<JsonDocument>(comfy + "/history/" + id, cancellationToken);
                if (history == null || !history.RootElement.TryGetProperty(id, out var completed))
                    continue;

                if (!completed.GetProperty("outputs").TryGetProperty("7", out var output))
                    return StatusCode(502, new { code = "local_model" });

                var image = output.GetProperty("images")[0];
                var filename = Uri.EscapeDataString(image.GetProperty("filename").GetString() ?? "");
                var folder = Uri.EscapeDataString(image.GetProperty("subfolder").GetString() ?? "");
                var bytes = await Client.GetByteArrayAsync(comfy + $"/view?type=output&filename={filename}&subfolder={folder}", cancellationToken);
                return Json(new { image = Convert.ToBase64String(bytes), mime = "image/png" });
            }

            return StatusCode(504, new { code = "local_model" });
        }
        catch (HttpRequestException) { return StatusCode(503, new { code = "local_unavailable" }); }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return StatusCode(504, new { code = "provider" });
        }
        finally
        {
            GenerationSlot.Release();
        }
    }

    private static object[] Link(string node, int output) => [node, output];

    private static bool ValidName(string value) =>
        !string.IsNullOrWhiteSpace(value) && value.Length <= 100 &&
        value.All(character => char.IsLetterOrDigit(character) || char.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark || " -–/'’.".Contains(character));

    public sealed record BouquetSelection(FlowerSelection[] Flowers, string Wrapping, string Ribbon, string ReferenceImage);
    public sealed record FlowerSelection(string Name, int Count);
}
