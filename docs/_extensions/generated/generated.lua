-- Shortcode {{< generated datei.md >}}: fügt eine von «ahv build-docs» erzeugte Datei aus docs/_generated ein.
-- Anders als {{< include >}} liest er die Datei erst beim Rendern, also nach dem Vorab-Skript _prerender.py.
return {
  ["generated"] = function(args)
    local name = pandoc.utils.stringify(args[1])
    local path = quarto.project.directory .. "/_generated/" .. name
    local file = io.open(path, "r")
    if file == nil then
      return pandoc.Para({ pandoc.Strong("Fehlt: _generated/" .. name .. ". Zuerst «uv run ahv build-docs» ausführen.") })
    end
    local text = file:read("a")
    file:close()
    return pandoc.read(text, "markdown-raw_html").blocks
  end
}
