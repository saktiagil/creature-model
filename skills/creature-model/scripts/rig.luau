-- Run with robloxstudio execute_luau (edit peer). Fill NAME, SOURCE and JOINTS from build.mjs output.
local NAME = "MuraiBatu" -- AssetProvider species id
local SOURCE = workspace["MuraiBatu GBK"] -- model inserted from the uploaded asset, not moved yet
local ORIGIN = CFrame.new(0, 50, 0) -- the position passed to insert_asset
local PARENT = game:GetService("ReplicatedStorage").Assets.Birds
local JOINTS = { -- paste "joints" here
	Body = Vector3.new(0, 0.3973, 0), Head = Vector3.new(0, 0.7379, -0.0993),
}

assert(not PARENT:FindFirstChild(NAME), NAME .. " already exists")
for _, d in SOURCE:GetDescendants() do
	local g = d:IsA("MeshPart") and d.Name:split("__")[1]
	assert(not g or g == "Legs" or JOINTS[g], "no joint for " .. tostring(g))
end
local meshes, byGroup = {}, {}
for _, d in SOURCE:GetDescendants() do
	if d:IsA("MeshPart") then
		local p = d:Clone()
		p:ClearAllChildren()
		-- the importer leaves the bird facing +Z
		p.CFrame = CFrame.Angles(0, math.pi, 0) * (ORIGIN:Inverse() * d.CFrame)
		p.Color = Color3.fromHex(d.Name:split("__")[2])
		p.Material = Enum.Material.SmoothPlastic
		p.Anchored, p.CanCollide, p.CanTouch, p.Massless = false, false, false, true
		table.insert(meshes, p)
		local g = d.Name:split("__")[1]
		local best = byGroup[g]
		local function volume(x) return x.Size.X * x.Size.Y * x.Size.Z end
		if not best or volume(p) > volume(best) then byGroup[g] = p end
	end
end

local model = Instance.new("Model")
model.Name = NAME
local root = Instance.new("Part")
root.Name, root.Size, root.Transparency = "Root", Vector3.one * 0.2, 1
root.Anchored, root.CanCollide, root.CFrame = true, false, CFrame.identity
root.Parent = model -- Root first: PlaceholderAssetBuilder.MoveTo relies on the order

local order = { "Body", "Head", "Tail", "Beak", "WingL", "WingR" }
for _, n in order do
	if byGroup[n] then byGroup[n].Name = n; byGroup[n].Parent = model end
end
for _, p in meshes do
	if not p.Parent then
		local w = Instance.new("WeldConstraint")
		local g = byGroup[p.Name:split("__")[1]]
		w.Part0 = if g and g ~= p then g else root -- the largest leg mesh welds to Root, never to itself
		p.Parent = model
		w.Part1, w.Parent = p, p
	end
end
local parentOf = { Body = "Root", Head = "Body", Tail = "Body", Beak = "Head", WingL = "Body", WingR = "Body" }
for _, n in order do
	local b = byGroup[n]
	if b then
		local a = parentOf[n] == "Root" and root or byGroup[parentOf[n]]
		local pivot = CFrame.new(JOINTS[n])
		local j = Instance.new("Motor6D")
		j.Name, j.Part0, j.Part1 = n, a, b
		j.C0, j.C1 = a.CFrame:Inverse() * pivot, b.CFrame:Inverse() * pivot
		j.Parent = a
	end
end
model.PrimaryPart = root
model.Parent = PARENT
SOURCE:Destroy()
local beak = byGroup.Beak
return { parts = #model:GetChildren(), beakZ = beak and beak.Position.Z, wingLx = byGroup.WingL and byGroup.WingL.Position.X }
